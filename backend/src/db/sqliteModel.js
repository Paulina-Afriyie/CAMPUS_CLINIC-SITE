import {
  generateRecordId,
  getConnectionState,
  getDb,
  runInTransaction,
} from './connection.js';
import { ALL_TABLE_SPECS, ensureAllTables } from './tables.js';

const modelRegistry = new Map();
const ensuredDbs = new WeakSet();

function ensureSchemaForDb(db) {
  if (!ensuredDbs.has(db)) {
    ensureAllTables(db);
    ensuredDbs.add(db);
  }
}

function unwrapId(value) {
  if (value == null) return value;
  if (typeof value === 'object') {
    if (value instanceof Date) return value;
    if (value._id != null) return String(value._id);
    if (value.id != null) return String(value.id);
  }
  return String(value);
}

function coerceFieldValue(def, value) {
  if (value === undefined) return undefined;
  let next = value;

  if (next === null) return null;

  if (def.type === 'id') {
    next = unwrapId(next);
    if (next === '') return null;
  } else if (def.type === 'string') {
    next = String(next);
    if (def.trim) next = next.trim();
    if (def.uppercase) next = next.toUpperCase();
    if (def.lowercase) next = next.toLowerCase();
  } else if (def.type === 'boolean') {
    next = Boolean(next);
  } else if (def.type === 'number') {
    next = typeof next === 'number' ? next : Number(next);
  } else if (def.type === 'date') {
    next = next instanceof Date ? next : new Date(next);
  }

  if (typeof def.set === 'function') {
    next = def.set(next);
  }

  return next;
}

function toSqlValue(def, value) {
  if (value === undefined || value === null) return null;
  if (def?.type === 'boolean') return value ? 1 : 0;
  if (def?.type === 'date') {
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (def?.type === 'mixed') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (def?.type === 'id') {
    return unwrapId(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function fromSqlValue(def, raw) {
  if (raw === null || raw === undefined) {
    if (def && Object.prototype.hasOwnProperty.call(def, 'default') && def.default === null) {
      return null;
    }
    return undefined;
  }
  if (!def) return raw;
  if (def.type === 'boolean') return Boolean(raw);
  if (def.type === 'number') return Number(raw);
  if (def.type === 'date') return new Date(raw);
  if (def.type === 'mixed') {
    if (typeof raw === 'string' && (raw.startsWith('{') || raw.startsWith('['))) {
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
    return raw;
  }
  return raw;
}

function normalizeUniqueError(err, tableName) {
  const message = String(err?.message || '');
  if (
    err?.code !== 'SQLITE_CONSTRAINT_UNIQUE' &&
    !/UNIQUE constraint failed/i.test(message)
  ) {
    return err;
  }

  const match = message.match(/UNIQUE constraint failed:\s*([^\r\n]+)/i);
  const cols = match
    ? match[1]
        .split(',')
        .map((part) => part.trim().split('.').pop())
    : [];

  const spec = ALL_TABLE_SPECS.find((s) => s.name === tableName);
  const matchedIndex = spec?.indexes.find((idx) => {
    if (!idx.options?.unique) return false;
    const idxCols = Object.keys(idx.keys);
    return idxCols.length === cols.length && idxCols.every((c, i) => c === cols[i]);
  });

  const wrapped = new Error(
    matchedIndex
      ? `E11000 duplicate key error index: ${matchedIndex.options.name} (${message})`
      : `E11000 duplicate key error (${message})`,
  );
  wrapped.code = 11000;
  wrapped.sqliteCode = err?.code;
  return wrapped;
}

function compileWhere(filter, fields, params) {
  if (!filter || typeof filter !== 'object' || Object.keys(filter).length === 0) {
    return '1 = 1';
  }

  const allowedCols = new Set(['_id', 'createdAt', 'updatedAt', ...Object.keys(fields)]);
  const clauses = [];

  for (const [key, rawVal] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(rawVal)) {
      if (rawVal.length === 0) {
        clauses.push('1 = 0');
        continue;
      }
      const parts = rawVal.map((sub) => `(${compileWhere(sub, fields, params)})`);
      clauses.push(`(${parts.join(' OR ')})`);
      continue;
    }

    if (key === '$and' && Array.isArray(rawVal)) {
      if (rawVal.length === 0) continue;
      const parts = rawVal.map((sub) => `(${compileWhere(sub, fields, params)})`);
      clauses.push(`(${parts.join(' AND ')})`);
      continue;
    }

    if (!allowedCols.has(key)) {
      throw new Error(`Unknown filter column: ${key}`);
    }

    const def =
      fields[key] ||
      (key === '_id'
        ? { type: 'id' }
        : key === 'createdAt' || key === 'updatedAt'
          ? { type: 'date' }
          : null);

    if (rawVal === undefined) continue;

    if (rawVal === null) {
      clauses.push(`${key} IS NULL`);
      continue;
    }

    if (
      typeof rawVal === 'object' &&
      !(rawVal instanceof Date) &&
      rawVal._id === undefined &&
      rawVal.id === undefined &&
      !Array.isArray(rawVal)
    ) {
      const ops = Object.entries(rawVal);
      if (ops.length === 0) {
        clauses.push('1 = 1');
        continue;
      }
      for (const [op, opVal] of ops) {
        if (op === '$in') {
          const list = Array.isArray(opVal) ? opVal : [];
          if (list.length === 0) {
            clauses.push('1 = 0');
          } else {
            const placeholders = list.map(() => '?').join(', ');
            for (const item of list) {
              params.push(toSqlValue(def, coerceFieldValue(def || {}, item)));
            }
            clauses.push(`${key} IN (${placeholders})`);
          }
        } else if (op === '$ne') {
          if (opVal === null || opVal === undefined) {
            clauses.push(`${key} IS NOT NULL`);
          } else {
            params.push(toSqlValue(def, coerceFieldValue(def || {}, opVal)));
            clauses.push(`(${key} IS NULL OR ${key} != ?)`);
          }
        } else if (op === '$gte') {
          params.push(toSqlValue(def, coerceFieldValue(def || {}, opVal)));
          clauses.push(`${key} >= ?`);
        } else if (op === '$gt') {
          params.push(toSqlValue(def, coerceFieldValue(def || {}, opVal)));
          clauses.push(`${key} > ?`);
        } else if (op === '$lte') {
          params.push(toSqlValue(def, coerceFieldValue(def || {}, opVal)));
          clauses.push(`${key} <= ?`);
        } else if (op === '$lt') {
          params.push(toSqlValue(def, coerceFieldValue(def || {}, opVal)));
          clauses.push(`${key} < ?`);
        } else if (op === '$exists') {
          clauses.push(opVal ? `${key} IS NOT NULL` : `${key} IS NULL`);
        } else {
          throw new Error(`Unsupported query operator: ${op}`);
        }
      }
      continue;
    }

    const sqlVal = toSqlValue(def, coerceFieldValue(def || {}, rawVal));
    if (sqlVal === null) {
      clauses.push(`${key} IS NULL`);
    } else {
      params.push(sqlVal);
      clauses.push(`${key} = ?`);
    }
  }

  return clauses.length > 0 ? clauses.join(' AND ') : '1 = 1';
}

function compileOrderBy(sortSpec, fields) {
  if (!sortSpec || typeof sortSpec !== 'object') return '';
  const allowedCols = new Set(['_id', 'createdAt', 'updatedAt', ...Object.keys(fields)]);
  const parts = [];
  for (const [col, dir] of Object.entries(sortSpec)) {
    if (!allowedCols.has(col)) continue;
    parts.push(`${col} ${Number(dir) < 0 || dir === 'desc' ? 'DESC' : 'ASC'}`);
  }
  return parts.length > 0 ? ` ORDER BY ${parts.join(', ')}` : '';
}

function makeSelectSet(selectSpec) {
  if (!selectSpec) return null;
  const cols =
    typeof selectSpec === 'string'
      ? selectSpec.trim().split(/\s+/).filter(Boolean)
      : Array.isArray(selectSpec)
        ? selectSpec.map(String)
        : Object.keys(selectSpec).filter((k) => selectSpec[k]);
  if (cols.length === 0) return null;
  const set = new Set(['_id', ...cols]);
  return set;
}

function applySelectToPlain(obj, selectSpec) {
  const allow = makeSelectSet(selectSpec);
  if (!allow) return obj;
  const filtered = {};
  for (const key of Object.keys(obj)) {
    if (allow.has(key)) filtered[key] = obj[key];
  }
  if (obj.id !== undefined) filtered.id = obj.id;
  return filtered;
}

async function resolvePopulateSpecs(docs, populateSpecs) {
  if (!populateSpecs || populateSpecs.length === 0 || docs.length === 0) return;

  for (const rawSpec of populateSpecs) {
    const spec =
      typeof rawSpec === 'string' ? { path: rawSpec } : rawSpec;
    if (!spec?.path) continue;

    for (const doc of docs) {
      const currentVal = doc[spec.path];
      if (!currentVal) continue;

      const refId =
        typeof currentVal === 'object' && currentVal._id
          ? String(currentVal._id)
          : String(currentVal);

      const fieldDef = doc.constructor?.schemaDef?.fields?.[spec.path];
      const refModelName = fieldDef?.ref;
      const RefModel = refModelName ? modelRegistry.get(refModelName) : null;
      if (!RefModel) continue;

      let q = RefModel.findById(refId);
      if (spec.select) q = q.select(spec.select);
      if (spec.populate) q = q.populate(spec.populate);
      const related = await q.exec();
      if (related) {
        doc[spec.path] = related;
      }
    }
  }
}

function parsePopulateArgs(arg1, arg2) {
  if (!arg1) return [];
  if (Array.isArray(arg1)) {
    return arg1.map((item) => (typeof item === 'string' ? { path: item } : item));
  }
  if (typeof arg1 === 'string') {
    const parts = arg1.trim().split(/\s+/).filter(Boolean);
    if (parts.length > 1 && !arg2) {
      return parts.map((p) => ({ path: p }));
    }
    return [{ path: arg1, ...(arg2 ? { select: arg2 } : {}) }];
  }
  return [arg1];
}

/**
 * Creates a SQLite-backed active-record model with schema validation,
 * hooks, transactions, indexes, and `.populate()` support.
 */
export function createSqliteModel({
  name,
  tableName,
  fields,
  indexes = [],
  toJSONTransform = null,
}) {
  const schemaHooks = {
    preValidate: [],
    preSave: [],
    postSave: [],
    postInit: [],
    preDeleteOne: [],
    preFindOneAndDelete: [],
  };

  const paths = Object.freeze({
    _id: { path: '_id', instance: 'ObjectId' },
    createdAt: { path: 'createdAt', instance: 'Date' },
    updatedAt: { path: 'updatedAt', instance: 'Date' },
    ...Object.fromEntries(
      Object.entries(fields).map(([key, def]) => [key, { path: key, ...def }]),
    ),
  });

  const schemaDef = {
    name,
    tableName,
    fields,
    paths,
    indexes() {
      return indexes;
    },
  };

  const allColumns = ['_id', ...Object.keys(fields), 'createdAt', 'updatedAt'];

  class ModelDocument {
    constructor(initial = {}, { fromDb = false } = {}) {
      Object.defineProperty(this, '_isNew', {
        value: !fromDb,
        writable: true,
        enumerable: false,
      });
      Object.defineProperty(this, '_original', {
        value: {},
        writable: true,
        enumerable: false,
      });
      Object.defineProperty(this, '_populated', {
        value: new Map(),
        writable: true,
        enumerable: false,
      });

      this._id = initial._id ? unwrapId(initial._id) : generateRecordId();

      for (const [key, def] of Object.entries(fields)) {
        const hasVal = Object.prototype.hasOwnProperty.call(initial, key) && initial[key] !== undefined;
        let val;
        if (hasVal) {
          val = coerceFieldValue(def, initial[key]);
        } else if (Object.prototype.hasOwnProperty.call(def, 'default')) {
          val = typeof def.default === 'function' ? def.default() : def.default;
          if (val !== undefined) val = coerceFieldValue(def, val);
        } else {
          val = undefined;
        }
        if (val !== undefined || def.default === null) {
          this[key] = val;
        }
      }

      this.createdAt = initial.createdAt ? new Date(initial.createdAt) : new Date();
      this.updatedAt = initial.updatedAt ? new Date(initial.updatedAt) : new Date();

      if (fromDb) {
        for (const key of Object.keys(fields)) {
          this._original[key] =
            this[key] instanceof Date ? new Date(this[key].getTime()) : this[key];
        }
        this._original.createdAt = new Date(this.createdAt.getTime());
        this._original.updatedAt = new Date(this.updatedAt.getTime());
        for (const fn of schemaHooks.postInit) {
          fn.call(this);
        }
      }
    }

    get id() {
      return String(this._id);
    }

    isModified(path) {
      if (this._isNew) return true;
      const cur = this[path];
      const orig = this._original[path];
      if (cur instanceof Date && orig instanceof Date) {
        return cur.getTime() !== orig.getTime();
      }
      if (typeof cur === 'object' && cur?._id) {
        return String(cur._id) !== String(orig ?? '');
      }
      return cur !== orig;
    }

    async populate(arg1, arg2) {
      const specs = parsePopulateArgs(arg1, arg2);
      await resolvePopulateSpecs([this], specs);
      return this;
    }

    _validateFieldsSync() {
      const errors = [];
      const errorsByField = {};
      const recordErr = (field, message) => {
        errors.push(message);
        if (!errorsByField[field]) {
          errorsByField[field] = new Error(message);
        }
      };

      for (const [key, def] of Object.entries(fields)) {
        let val = this[key];
        if (val !== undefined) {
          val = coerceFieldValue(def, val);
          this[key] = val;
        }

        const isRequired = Array.isArray(def.required) ? def.required[0] : Boolean(def.required);
        const reqMsg = Array.isArray(def.required) ? def.required[1] : `${key} is required`;

        if (isRequired && (val === undefined || val === null || val === '')) {
          recordErr(key, reqMsg);
          continue;
        }

        if (val === undefined || val === null) continue;

        if (def.type === 'string') {
          if (def.minlength != null && val.length < def.minlength) {
            recordErr(key, `${key} must be at least ${def.minlength} characters`);
          }
          if (def.maxlength != null && val.length > def.maxlength) {
            recordErr(key, `${key} must be at most ${def.maxlength} characters`);
          }
          if (def.enum && !def.enum.includes(val)) {
            recordErr(key, `${key}: "${val}" is not a valid enum value`);
          }
          if (def.match) {
            const [re, msg] = Array.isArray(def.match) ? def.match : [def.match, `${key} format is invalid`];
            if (!re.test(val)) recordErr(key, msg);
          }
        }

        if (def.type === 'number') {
          if (!Number.isFinite(val)) {
            recordErr(key, `${key} must be a valid number`);
          } else {
            if (def.min != null && val < def.min) recordErr(key, `${key} must be >= ${def.min}`);
            if (def.max != null && val > def.max) recordErr(key, `${key} must be <= ${def.max}`);
          }
        }

        if (def.validate) {
          const vFn = typeof def.validate === 'function' ? def.validate : def.validate.validator;
          const vMsg = typeof def.validate === 'object' ? def.validate.message : `${key} validation failed`;
          const ok = vFn.call(this, val);
          if (ok === false) {
            recordErr(key, typeof vMsg === 'function' ? vMsg({ value: val }) : vMsg);
          }
        }
      }

      if (errors.length === 0) return null;
      const err = new Error(`${name} validation failed: ${errors.join('; ')}`);
      err.name = 'ValidationError';
      err.errors = errorsByField;
      return err;
    }

    validateSync() {
      return this._validateFieldsSync();
    }

    async validate() {
      for (const fn of schemaHooks.preValidate) {
        await fn.call(this);
      }

      const err = this._validateFieldsSync();
      if (err) throw err;

      // Support async custom validators if any field defines one.
      for (const [key, def] of Object.entries(fields)) {
        const val = this[key];
        if (val !== undefined && val !== null && def.validate) {
          const vFn = typeof def.validate === 'function' ? def.validate : def.validate.validator;
          const vMsg = typeof def.validate === 'object' ? def.validate.message : `${key} validation failed`;
          const ok = await vFn.call(this, val);
          if (!ok) {
            const msg = typeof vMsg === 'function' ? vMsg({ value: val }) : vMsg;
            const asyncErr = new Error(`${name} validation failed: ${msg}`);
            asyncErr.name = 'ValidationError';
            asyncErr.errors = { [key]: new Error(msg) };
            throw asyncErr;
          }
        }
      }
    }

    async save() {
      await this.validate();

      const now = new Date();
      if (this._isNew && !this.createdAt) this.createdAt = now;
      this.updatedAt = now;

      for (const fn of schemaHooks.preSave) {
        await fn.call(this);
      }

      const db = getDb();
      ensureSchemaForDb(db);

      const values = allColumns.map((col) => {
        if (col === '_id') return unwrapId(this._id);
        if (col === 'createdAt') return this.createdAt.toISOString();
        if (col === 'updatedAt') return this.updatedAt.toISOString();
        return toSqlValue(fields[col], this[col]);
      });

      try {
        if (this._isNew) {
          const placeholders = allColumns.map(() => '?').join(', ');
          const sql = `INSERT INTO ${tableName} (${allColumns.join(', ')}) VALUES (${placeholders})`;
          db.prepare(sql).run(...values);
        } else {
          const setCols = allColumns.filter((c) => c !== '_id' && c !== 'createdAt');
          const setClause = setCols.map((c) => `${c} = ?`).join(', ');
          const updateVals = setCols.map((c) =>
            c === 'updatedAt'
              ? this.updatedAt.toISOString()
              : toSqlValue(fields[c], this[c]),
          );
          updateVals.push(unwrapId(this._id));
          db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE _id = ?`).run(...updateVals);
        }
      } catch (err) {
        throw normalizeUniqueError(err, tableName);
      }

      this._isNew = false;
      for (const key of Object.keys(fields)) {
        this._original[key] =
          this[key] instanceof Date ? new Date(this[key].getTime()) : this[key];
      }
      this._original.createdAt = new Date(this.createdAt.getTime());
      this._original.updatedAt = new Date(this.updatedAt.getTime());

      for (const fn of schemaHooks.postSave) {
        await fn.call(this, this);
      }

      return this;
    }

    async deleteOne() {
      for (const fn of schemaHooks.preDeleteOne) {
        await fn.call(this);
      }
      const db = getDb();
      ensureSchemaForDb(db);
      const info = db.prepare(`DELETE FROM ${tableName} WHERE _id = ?`).run(unwrapId(this._id));
      return { acknowledged: true, deletedCount: Number(info.changes || 0) };
    }

    equals(other) {
      return String(this._id) === String(other?._id ?? other);
    }

    toObject() {
      const out = { _id: this._id, id: String(this._id) };
      for (const key of Object.keys(fields)) {
        if (this[key] !== undefined) {
          if (this[key] && typeof this[key].toJSON === 'function') {
            out[key] = this[key].toJSON();
          } else {
            out[key] = this[key];
          }
        }
      }
      out.createdAt = this.createdAt;
      out.updatedAt = this.updatedAt;
      return out;
    }

    toJSON() {
      const ret = this.toObject();
      if (typeof toJSONTransform === 'function') {
        return toJSONTransform(this, ret);
      }
      ret.id = String(ret._id);
      return ret;
    }
  }

  function hydrateRow(row, { lean = false, selectSpec = null } = {}) {
    if (!row) return null;
    const initial = { _id: row._id, createdAt: row.createdAt, updatedAt: row.updatedAt };
    for (const [key, def] of Object.entries(fields)) {
      const val = fromSqlValue(def, row[key]);
      if (val !== undefined || def.default === null) {
        initial[key] = val;
      }
    }
    if (lean) {
      return applySelectToPlain(initial, selectSpec);
    }
    const doc = new ModelDocument(initial, { fromDb: true });
    if (selectSpec) {
      const allow = makeSelectSet(selectSpec);
      for (const key of Object.keys(fields)) {
        if (!allow.has(key)) delete doc[key];
      }
    }
    return doc;
  }

  class QueryBuilder {
    constructor(mode, filter = {}, extra = {}) {
      this._mode = mode;
      this._filter = filter;
      this._extra = extra;
      this._sort = null;
      this._select = null;
      this._limit = null;
      this._lean = false;
      this._populates = [];
    }

    getFilter() {
      return this._filter;
    }

    get model() {
      return ModelDocument;
    }

    sort(sortObj) {
      this._sort = sortObj;
      return this;
    }

    select(selectSpec) {
      this._select = selectSpec;
      return this;
    }

    limit(n) {
      this._limit = n;
      return this;
    }

    lean() {
      this._lean = true;
      return this;
    }

    session() {
      return this;
    }

    populate(arg1, arg2) {
      this._populates.push(...parsePopulateArgs(arg1, arg2));
      return this;
    }

    async exec() {
      const db = getDb();
      ensureSchemaForDb(db);

      if (this._mode === 'find') {
        const params = [];
        const where = compileWhere(this._filter, fields, params);
        const orderBy = compileOrderBy(this._sort, fields);
        const limitSql = this._limit != null ? ` LIMIT ${Number(this._limit)}` : '';
        const rows = db
          .prepare(`SELECT * FROM ${tableName} WHERE ${where}${orderBy}${limitSql}`)
          .all(...params);
        const docs = rows.map((r) => hydrateRow(r, { lean: this._lean, selectSpec: this._select }));
        if (!this._lean && this._populates.length > 0) {
          await resolvePopulateSpecs(docs, this._populates);
        } else if (this._lean && this._populates.length > 0) {
          // Populate on lean plain docs via temporary ModelDocument wrapper
          for (const d of docs) {
            await resolvePopulateSpecs([Object.assign(d, { constructor: ModelDocument })], this._populates);
            delete d.constructor;
          }
        }
        return docs;
      }

      if (this._mode === 'findOne') {
        const params = [];
        const where = compileWhere(this._filter, fields, params);
        const orderBy = compileOrderBy(this._sort, fields);
        const row = db
          .prepare(`SELECT * FROM ${tableName} WHERE ${where}${orderBy} LIMIT 1`)
          .get(...params);
        if (!row) return null;
        const doc = hydrateRow(row, { lean: this._lean, selectSpec: this._select });
        if (this._populates.length > 0) {
          if (this._lean) {
            await resolvePopulateSpecs([Object.assign(doc, { constructor: ModelDocument })], this._populates);
            delete doc.constructor;
          } else {
            await resolvePopulateSpecs([doc], this._populates);
          }
        }
        return doc;
      }

      if (this._mode === 'findOneAndUpdate') {
        const result = await executeFindOneAndUpdate(
          this._filter,
          this._extra.update,
          this._extra.options,
        );
        if (!result) return null;
        if (this._populates.length > 0) {
          await resolvePopulateSpecs([result], this._populates);
        }
        return this._lean ? result.toJSON() : result;
      }

      if (this._mode === 'findOneAndDelete') {
        for (const fn of schemaHooks.preFindOneAndDelete) {
          await fn.call(this);
        }
        const params = [];
        const where = compileWhere(this._filter, fields, params);
        const row = db.prepare(`SELECT * FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);
        if (!row) return null;
        db.prepare(`DELETE FROM ${tableName} WHERE _id = ?`).run(row._id);
        return hydrateRow(row, { lean: this._lean, selectSpec: this._select });
      }

      return null;
    }

    then(onFulfilled, onRejected) {
      return this.exec().then(onFulfilled, onRejected);
    }
  }

  function applyUpdateOps(doc, update, { isInsert = false } = {}) {
    const plain = update || {};
    const $set =
      plain.$set ||
      (!plain.$inc && !plain.$unset && !plain.$setOnInsert ? plain : null);
    if ($set && typeof $set === 'object') {
      for (const [k, v] of Object.entries($set)) {
        if (k === '_id' || k === 'createdAt') continue;
        if (Object.prototype.hasOwnProperty.call(fields, k)) {
          doc[k] = coerceFieldValue(fields[k], v);
        }
      }
    }
    if (isInsert && plain.$setOnInsert && typeof plain.$setOnInsert === 'object') {
      for (const [k, v] of Object.entries(plain.$setOnInsert)) {
        if (k === '_id' || k === 'createdAt') continue;
        if (Object.prototype.hasOwnProperty.call(fields, k)) {
          doc[k] = coerceFieldValue(fields[k], v);
        }
      }
    }
    if (plain.$inc && typeof plain.$inc === 'object') {
      for (const [k, delta] of Object.entries(plain.$inc)) {
        if (Object.prototype.hasOwnProperty.call(fields, k)) {
          doc[k] = Number(doc[k] || 0) + Number(delta);
        }
      }
    }
    if (plain.$unset && typeof plain.$unset === 'object') {
      for (const k of Object.keys(plain.$unset)) {
        if (Object.prototype.hasOwnProperty.call(fields, k)) {
          doc[k] = fields[k].default === null ? null : undefined;
        }
      }
    }
  }

  async function executeFindOneAndUpdate(filter, update, options = {}) {
    return runInTransaction(async (db) => {
      ensureSchemaForDb(db);
      const params = [];
      const where = compileWhere(filter, fields, params);
      const existingRow = db.prepare(`SELECT * FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);

      if (!existingRow) {
        if (!options.upsert) return null;
        const seedData = {};
        if (filter && typeof filter === 'object') {
          for (const [k, v] of Object.entries(filter)) {
            if (!k.startsWith('$') && (v === null || typeof v !== 'object' || v instanceof Date || v._id)) {
              seedData[k] = v;
            }
          }
        }
        const doc = new ModelDocument(seedData, { fromDb: false });
        applyUpdateOps(doc, update, { isInsert: true });
        if (options.runValidators === false) {
          doc.updatedAt = new Date();
          if (!doc.createdAt) doc.createdAt = doc.updatedAt;
          const values = allColumns.map((col) => {
            if (col === '_id') return unwrapId(doc._id);
            if (col === 'createdAt') return doc.createdAt.toISOString();
            if (col === 'updatedAt') return doc.updatedAt.toISOString();
            return toSqlValue(fields[col], doc[col]);
          });
          try {
            db.prepare(
              `INSERT INTO ${tableName} (${allColumns.join(', ')}) VALUES (${allColumns.map(() => '?').join(', ')})`,
            ).run(...values);
          } catch (err) {
            throw normalizeUniqueError(err, tableName);
          }
          doc._isNew = false;
          return doc;
        }
        return doc.save();
      }

      const beforeDoc = hydrateRow(existingRow);
      const working = hydrateRow(existingRow);
      applyUpdateOps(working, update);
      await working.save();
      return options.new === false ? beforeDoc : working;
    });
  }

  ModelDocument.modelName = name;
  ModelDocument.schemaDef = schemaDef;
  ModelDocument.schema = schemaDef;
  ModelDocument.hooks = schemaHooks;

  Object.defineProperty(ModelDocument, 'db', {
    get() {
      return getConnectionState();
    },
  });

  ModelDocument.pre = (event, fn) => {
    const key =
      event === 'validate'
        ? 'preValidate'
        : event === 'save'
          ? 'preSave'
          : event === 'deleteOne'
            ? 'preDeleteOne'
            : event === 'findOneAndDelete'
              ? 'preFindOneAndDelete'
              : null;
    if (key) schemaHooks[key].push(fn);
  };

  ModelDocument.post = (event, fn) => {
    const key = event === 'save' ? 'postSave' : event === 'init' ? 'postInit' : null;
    if (key) schemaHooks[key].push(fn);
  };

  ModelDocument.find = (filter = {}) => new QueryBuilder('find', filter);
  ModelDocument.findOne = (filter = {}) => new QueryBuilder('findOne', filter);
  ModelDocument.findById = (id) =>
    id == null ? new QueryBuilder('findOne', { _id: '__none__' }) : new QueryBuilder('findOne', { _id: id });

  ModelDocument.create = async (input) => {
    if (Array.isArray(input)) {
      const created = [];
      for (const item of input) {
        const doc = new ModelDocument(item);
        await doc.save();
        created.push(doc);
      }
      return created;
    }
    const doc = new ModelDocument(input);
    await doc.save();
    return doc;
  };

  ModelDocument.findOneAndUpdate = (filter, update, options = {}) =>
    new QueryBuilder('findOneAndUpdate', filter, { update, options });

  ModelDocument.findByIdAndUpdate = (id, update, options = {}) =>
    new QueryBuilder('findOneAndUpdate', { _id: id }, { update, options });

  ModelDocument.findOneAndDelete = (filter = {}) => new QueryBuilder('findOneAndDelete', filter);

  ModelDocument.updateOne = async (filter, update) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const existingRow = db.prepare(`SELECT * FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);
    if (!existingRow) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };

    const doc = hydrateRow(existingRow);
    applyUpdateOps(doc, update);
    doc.updatedAt = new Date();
    const setCols = allColumns.filter((c) => c !== '_id' && c !== 'createdAt');
    const setClause = setCols.map((c) => `${c} = ?`).join(', ');
    const updateVals = setCols.map((c) =>
      c === 'updatedAt' ? doc.updatedAt.toISOString() : toSqlValue(fields[c], doc[c]),
    );
    updateVals.push(existingRow._id);

    try {
      const info = db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE _id = ?`).run(...updateVals);
      return { acknowledged: true, matchedCount: 1, modifiedCount: Number(info.changes || 0) };
    } catch (err) {
      throw normalizeUniqueError(err, tableName);
    }
  };

  ModelDocument.updateMany = async (filter, update) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const rows = db.prepare(`SELECT * FROM ${tableName} WHERE ${where}`).all(...params);
    if (rows.length === 0) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };

    let modified = 0;
    const now = new Date();
    const setCols = allColumns.filter((c) => c !== '_id' && c !== 'createdAt');
    const setClause = setCols.map((c) => `${c} = ?`).join(', ');

    for (const row of rows) {
      const doc = hydrateRow(row);
      applyUpdateOps(doc, update);
      doc.updatedAt = now;
      const updateVals = setCols.map((c) =>
        c === 'updatedAt' ? doc.updatedAt.toISOString() : toSqlValue(fields[c], doc[c]),
      );
      updateVals.push(row._id);
      try {
        const info = db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE _id = ?`).run(...updateVals);
        modified += Number(info.changes || 0);
      } catch (err) {
        throw normalizeUniqueError(err, tableName);
      }
    }
    return { acknowledged: true, matchedCount: rows.length, modifiedCount: modified };
  };

  ModelDocument.deleteOne = async (filter = {}) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const row = db.prepare(`SELECT _id FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);
    if (!row) return { acknowledged: true, deletedCount: 0 };
    const info = db.prepare(`DELETE FROM ${tableName} WHERE _id = ?`).run(row._id);
    return { acknowledged: true, deletedCount: Number(info.changes || 0) };
  };

  ModelDocument.deleteMany = async (filter = {}) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const info = db.prepare(`DELETE FROM ${tableName} WHERE ${where}`).run(...params);
    return { acknowledged: true, deletedCount: Number(info.changes || 0) };
  };

  ModelDocument.countDocuments = async (filter = {}) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName} WHERE ${where}`).get(...params);
    return Number(row?.cnt || 0);
  };

  ModelDocument.exists = async (filter = {}) => {
    const db = getDb();
    ensureSchemaForDb(db);
    const params = [];
    const where = compileWhere(filter, fields, params);
    const row = db.prepare(`SELECT _id FROM ${tableName} WHERE ${where} LIMIT 1`).get(...params);
    return row ? { _id: row._id } : null;
  };

  ModelDocument.createIndexes = async () => {
    const db = getDb();
    ensureSchemaForDb(db);
  };

  modelRegistry.set(name, ModelDocument);
  return ModelDocument;
}
