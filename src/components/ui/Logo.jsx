import logo from "../../assets/utkal-group-logo.png";
import logoDark from "../../assets/utkal-group-logo-dark.png";

export default function Logo({ className = "" }) {
  return (
    <>
      <img src={logo} alt="Utkal Group" className={`${className} dark:hidden`} />
      <img
        src={logoDark}
        alt="Utkal Group"
        className={`${className} hidden dark:block`}
      />
    </>
  );
}
