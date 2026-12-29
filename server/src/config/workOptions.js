// Lists used by the API and the web app (src/data/workOptions.js re-exports
// them). The keys are stored in the database: add new ones, never rename one.

// How a person is employed
export const EMPLOYMENT_TYPES = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
  FREELANCE: "Freelance",
  INTERN: "Intern or trainee",
};

// Where a planned duty is done
export const WORK_MODES = {
  ONSITE: "On-site",
  REMOTE: "Remote",
  HYBRID: "Hybrid",
};

// Duties planned before this existed were all at the site.
export const workMode = (key) => WORK_MODES[key] || WORK_MODES.ONSITE;
export const employmentType = (key) => EMPLOYMENT_TYPES[key] || "";
