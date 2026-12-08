
import { Link } from "react-router-dom";
import Logo from "../assets/Yencare Logo.png";



const Footer = () => {

const date = new Date().getFullYear()



  return (
    <footer className="bg-gradient-to-br from-[#AB0048] via-[#8C003B] to-[#66012B] px-5 pb-7 pt-14 text-white sm:px-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_0.7fr_0.7fr_1fr]">
          <div>
            <Link
              to="/"
              className="flex items-center gap-2"
              aria-label="YɛnCare home"
            >
              <span className="flex h-9 w-9 items-center justify-center text-lg font-bold">
                <img src={Logo} alt="" />
              </span>
              <span className="display-font text-xl font-bold tracking-tight">
                YɛnCare
              </span>
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-6 text-[#F5D0DF]">
              Outpatient booking and live queues for USTED Campus Health
              Services — Kumasi Main Campus (Tanoso) and Mampong Campus Clinics.
            </p>
            
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#FFC712]">Explore</h2>
            <ul className="mt-5 space-y-3 text-sm text-[#F5D0DF]">
              <li>
                <Link
                  to="/appointments"
                  className="transition hover:text-white"
                >
                  Appointments
                </Link>
              </li>
              <li>
                <Link to="/queue" className="transition hover:text-white">
                  Queue tracking
                </Link>
              </li>
              <li>
                <Link to={{ pathname: "/", hash: "campus-facilities" }} className="transition hover:text-white">
                  Campus facilities
                </Link>
              </li>
             
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#FFC712]">Campus health</h2>
            <ul className="mt-5 space-y-3 text-sm text-[#F5D0DF]">
              <li>
                <Link to={{ pathname: "/", hash: "campus-facilities" }} className="transition hover:text-white">
                  USTED Kumasi &amp; Mampong Clinics
                </Link>
              </li>
              <li>
                <a
                  href="tel:+233322493283"
                  className="transition hover:text-white"
                >
                  Clinic: +233 32 249 3283
                </a>
              </li>
              <li>
                <a
                  href="mailto:registrar@usted.edu.gh"
                  className="transition hover:text-white"
                >
                  registrar@usted.edu.gh
                </a>
              </li>
              <li>
                <a
                  href="https://usted.edu.gh/"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-white"
                >
                  usted.edu.gh
                </a>
              </li>
            </ul>
          </div>
          {/* <div>
            <h2 className="text-sm font-bold text-[#FFC712]">
              Stay in the loop
            </h2>
            <p className="mt-5 text-sm leading-6 text-[#F5D0DF]">
              Useful updates for managing your care, occasionally.
            </p>
            <form
              className="mt-4 flex rounded-xl bg-[#24514d] p-1.5"
              onSubmit={(e) => e.preventDefault()}
            >
              <input
                aria-label="Email address"
                type="email"
                placeholder="Your email address"
                className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none placeholder:text-[#9ab8aa]"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFC712] text-[#66012B] transition hover:bg-white"
              >
                <FaArrowRight className="text-xs" />
              </button>
            </form>
          </div> */}
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-white/20 pt-6 text-sm text-[#F5D0DF] sm:flex-row sm:items-center sm:justify-between">
          <span>&copy; {date} YɛnCare. Built for USTED students &amp; staff (Tanoso, Kumasi &amp; Mampong).</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
