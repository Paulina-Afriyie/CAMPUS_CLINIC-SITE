import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Appointment } from '../src/models/Appointment.js';
import { Patient } from '../src/models/Patient.js';
import { resolveNhis, resolvePatientPhone, resolveSmsDestination } from '../src/patients/fields.js';
import { serializePatient } from '../src/patients/serialize.js';

describe('resolvePatientPhone', () => {
  it('prefers SQLite `phone` then HTTP `phoneNumber`', () => {
    assert.equal(resolvePatientPhone({ phone: '+233241234567' }), '+233241234567');
    assert.equal(resolvePatientPhone({ phoneNumber: '+233247001122' }), '+233247001122');
    assert.equal(
      resolvePatientPhone({ phone: '+233241234567', phoneNumber: '+233247001122' }),
      '+233241234567',
    );
    assert.equal(resolvePatientPhone({}), null);
  });
});

describe('resolveSmsDestination', () => {
  it('sends only to the phone entered for this booking', () => {
    assert.equal(
      resolveSmsDestination({ phone: '+233241234567' }, '024 700 1122'),
      '+233247001122',
    );
  });

  it('falls back to the number on file when none is submitted', () => {
    assert.equal(resolveSmsDestination({ phoneNumber: '+233208113344' }), '+233208113344');
  });

  it('ignores an invalid submitted number and uses the patient record', () => {
    assert.equal(
      resolveSmsDestination({ phone: '+233241234567' }, 'not-a-phone'),
      '+233241234567',
    );
  });
});

describe('serializePatient aliases', () => {
  it('emits both SQLite and HTTP names so SMS cannot read undefined', () => {
    const fromDb = serializePatient({
      id: 'p1',
      fullName: 'Efua Darko',
      studentIndex: '2062011100',
      phone: '+233247001122',
      nhisNumber: '12345678',
    });
    assert.equal(fromDb.phone, '+233247001122');
    assert.equal(fromDb.phoneNumber, '+233247001122');
    assert.equal(fromDb.nhisNumber, '12345678');
    assert.equal(fromDb.nhis, '12345678');

    const fromHttpStore = serializePatient({
      id: 'p2',
      fullName: 'Yaw Sarpong',
      phoneNumber: '+233208113344',
      nhis: '99',
    });
    assert.equal(fromHttpStore.phone, '+233208113344');
    assert.equal(fromHttpStore.phoneNumber, '+233208113344');
    assert.equal(fromHttpStore.nhisNumber, '99');
    assert.equal(fromHttpStore.nhis, '99');
  });
});

describe('Appointment.populateQueue field list', () => {
  it('only asks Patient for paths that exist on the schema', () => {
    const paths = Object.keys(Patient.schema.paths);
    for (const field of ['fullName', 'phone', 'studentIndex']) {
      assert.ok(paths.includes(field), `Patient schema missing ${field}`);
    }
    assert.equal(paths.includes('phoneNumber'), false);
    assert.match(String(Appointment.populateQueue), /fullName phone studentIndex/);
  });
});

describe('resolveNhis', () => {
  it('reads nhisNumber first', () => {
    assert.equal(resolveNhis({ nhisNumber: 'A', nhis: 'B' }), 'A');
    assert.equal(resolveNhis({ nhis: 'B' }), 'B');
  });
});
