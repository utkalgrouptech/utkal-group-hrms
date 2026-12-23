// Fixed wording of the joining kit, copied from
// templates/Utkal-Joining-Kit-Template.docx.
export const CHECKLIST = [
  ["Joining Form", "joiningForm"],
  ["Employee Details & Service Record", "employeeDetailsServiceRecord"],
  ["Terms & Condition Acceptance", "termsAndConditionAcceptance"],
  ["Annexure-1", "annexure1"],
  ["Penalties & Punishment Policy acceptance", "penaltiesAndPunishmentAcceptance"],
  ["PPE & Uniform Acceptance", "ppeAndUniformAcceptance"],
  ["Acceptance of Policies", "acceptanceOfPolicies"],
  ["Exit Form", "exitForm"],
  ["Employee Documents", "employeeDocuments"],
  ["Adhar Card Copy", "aadhaarCardCopy"],
  ["Pan Card Copy", "panCardCopy"],
  ["Passport Size Photographs-4", "passportPhotographs"],
  ["Bank Detail Proof copy", "bankDetailProof"],
  ["Education Certificate Copy", "educationCertificateCopy"],
  ["Medical Fitness Certificate", "medicalFitnessCertificate"],
  ["Police Verification", "policeVerification"],
  ["Self Declaration Form (Hand Written)", "selfDeclaration"],
  ["Offer Letter Acceptance Copy", "offerLetterAcceptanceCopy"],
  ["Induction for Registration fee structure", "inductionRegistrationFeeStructure"],
  ["Salary breakup sheet", "salaryBreakupSheet"],
  ["Annexure details", "annexureDetails"],
  ["Leave criteria", "leaveCriteria"],
];

export const IDENTITY_DOCUMENTS = ["PAN Card", "Passport", "Driving License"];

export const ASSETS = [
  "ID Card",
  "Paint",
  "Shirt",
  "Safety Shoe",
  "Safety Helmet",
  "Safety Goggles",
  "Safety Mask",
];

export const DECLARATION =
  "I declare that the information furnished above is correct to the best of my knowledge and belief. In case the information is found to be wholly or partially incorrect, I shall be liable for disciplinary action.";

// Printed around: the certificate or examination date, the date of birth in
// figures, and the date of birth in words.
export const DOB_DECLARATION = [
  "I testify that my date of birth as recorded in the Medical Card and the Service Card on the basis of Matriculation Certificate / School Leaving certificate / Medical Examination held on ",
  " is ",
  " (in figure) ",
  " (in words) and the same is correct. I am bound by this and that the same will not be disputed in future by me.",
];

// Each section: [heading, items]. An item is text, or [text, sub-items].
// Each group is one page of the original.
export const TERMS = [
  [
    ["1. Eligibility Criteria", [
      "Candidate must be between 22 to 55 years of age.",
      "Male candidates with relevant industrial experience will be preferred.",
      "Candidate must not be involved in any criminal, disciplinary, theft, or police cases.",
      "Candidate must be physically fit and free from chronic diseases such as BP, colour vision issues, hearing problems, or nerve-related disorders.",
    ]],
    ["2. Conduct & Discipline", [
      "Candidates must be well-groomed, properly dressed, and well-behaved.",
      "Alcohol and drug use is strictly prohibited within company premises and accommodation areas of work.",
      "Employees must respect and obey reporting authorities at all times.",
      ["Any involvement in strikes, union activities, unethical practices, or sabotage will lead to:", [
        "Immediate termination without salary",
        "Possible legal action",
        "Blacklisting from future employment at client sites",
      ]],
    ]],
    ["3. Employment Restrictions", [
      "Employees are strictly prohibited from joining any direct or indirect employment opportunities at client sites during their service and for 3 years after leaving the company.",
    ]],
  ],
  [
    ["4. Documentation Requirements", [
      ["At the time of joining, candidates must provide:", [
        "Original Adhara Card",
        "Educational certificates in original for verification",
        "Bank account details",
        "4 passport-size photographs",
        "Police Verification Certificate (mandatory)",
        "Self-declaration (handwritten) confirming no involvement in bribery or criminal cases",
      ]],
    ]],
    ["5. Accommodation & Facilities", [
      "Accommodation will be provided by the company; location and cost will be deducted by management.",
    ]],
    ["6. Uniform & PPE Policy", [
      ["Employees will receive:", ["2 sets of PPE and 2 pairs of shoes per year"]],
      ["At joining:", ["1 uniform + 1 pair of shoes", "Second uniform after 1 month"]],
      "Replacement of shoes will be provided if damaged",
      "Extra uniforms/shoes cost will be charged to the employee",
      "If an employee leaves within 1 year, Rs.6000 will be deducted towards PPE and uniform cost",
    ]],
    ["7. Medical & Safety", [
      "Annual medical check-up is mandatory (cost borne by employee)",
      ["Employees must follow:", [
        "Clients working guidelines",
        "Occupational Health & Safety procedures",
        "Training on fire safety, hazards, and PPE usage is mandatory",
      ]],
    ]],
  ],
  [
    ["8. Salary & Payment Terms", [
      "Salary will be paid within 10 days of the month (may vary in exigencies)",
      "New employees must complete a full calendar month or on duty for the balance number of days post his joining of the said month to receive salary; otherwise, salary will be put on hold",
      ["If on approved leave during salary processing:", [
        "70% salary will be paid",
        "Remaining paid after resuming within 3 days",
      ]],
    ]],
    ["9. Notice Period & Exit Policy", [
      "15 days’ notice period should be given by the employee who is on probation for a period of 6 months, or else money for the notice period would be deducted from salary.",
      "One month’ notice period will be applicable after six months of services.",
      ["Employees resigning need to give one month notice or else the employee has to pay back the notice money, failing which:", [
        "Legal action may be taken",
        "Employee may be blacklisted",
      ]],
      "Proper exit procedure must be followed before exit to get the release letter.",
    ]],
    ["10. Leave, Benefits & Deductions", [
      "Salary includes: Group insurance, Accommodation, Conveyance, Leave, Bonus, PF",
      "Insurance and medical costs will be deducted once activated",
    ]],
    ["11. Workplace Rules", [
      ["Employees must not engage in:", [
        "Bribery",
        "Unauthorized monetary transactions",
        "Personal work during duty hours",
      ]],
      "Gate pass and movement must be recorded through Head Office & Movement Register",
    ]],
    ["12. Rejoining Policy", [
      "No payment will be made unless the employee rejoins after absconding or any other cause",
      "Rejoining and payment approval will depend on management decision",
    ]],
  ],
];

export const LEAVE_POLICY = [
  ["Employees will be eligible for leave on completion of a full calendar year of service as under:", [
    "One day of leave for completion of 20 days of work done by them.",
    "This will not be applicable for those for whom leave wages have been included in the CTC.",
  ]],
  "Leave can be granted on completion of one year of service or on pro-rata in case of exigencies.",
  "In case of an emergency or hospitalization, leave may be approved by the Head Office (HO).",
  "Employees must submit their leave application at least 7 days in advance.",
  "All leave applications are subject to approval by the Head Office (HO).",
  "A follow-up call should be made 5 days before completion of the approved leave period.",
  "A fine of Rs.200 per day will be imposed for leave-related non-compliance as applicable under the approved leave policy.",
];

export const OVERTIME_POLICY = [
  "Each employee is allowed to perform a maximum of 6 days of overtime (OT).",
  "For up to 6 days of overtime: No food or additional allowances will be provided by the company.",
  "If overtime exceeds 6 days: The company will provide food facilities to the employee.",
  "Overtime will be distributed and calculated fairly and equally among employees, as per company policy.",
];

export const PENALTIES = [
  ["Failure to display Photo ID and/or failure to wear the prescribed uniform", "Warning 1st and 2nd\nRs 500/- per instance thereafter."],
  ["Being under the influence of alcohol, tobacco or any other prohibited substance; sleeping during duty hours; or any other serious misconduct during duty hours / unauthorized stay in a guest house after taking Alcohol", "Rs 1000/- per incident with removal of the offender and termination of employment."],
  ["Unsatisfactory performance", "500/- per instance thereafter and termination"],
  ["Absenteeism without approved leave or authorization", "Rs 200/- per day, it will continue day by day"],
  ["Any other breach, violation or contravention of company rules, terms or conditions of employment", "Rs 500/- will be imposed per day"],
  ["Failure to use or possess prescribed Personal Protective Equipment (PPE)", "Rs 200/- per instance"],
  ["Misbehaviour, theft, fraud, violence or other serious misconduct", "Rs 5000/- with removal of the offender and termination of employment."],
  ["Minimum monthly attendance requirement of 24 days, where applicable. Leave application not submitted through the prescribed channel", "Count as absenteeism and impose penalty accordingly."],
  ["Approved leave application not submitted to the concerned authority within the prescribed time", "Payment will be hold."],
  ["Absconding from assigned duty/site without authorization", "Rs 1000/- penalty along with Pending dues."],
  ["Failure to serve the applicable 15-day notice period and/or failure to complete the required clearance process", "F&F settlement amount hold."],
  ["On resignation/termination, employee fails to complete clearance within 15 days", "Payment will not be paid."],
  ["Employment/service of less than 21 days", "Payment will not be paid"],
  ["Leave application not submitted through the prescribed channel", "Payment will be hold."],
  ["Mobile phone found/used at the site in violation of site rules", "1st instance: Rs.1,000; 2nd instance: Rs.2,000. The employee shall also be informed/issued a warning on the same day."],
  ["Employee raises a complaint with a client in violation of the prescribed communication/escalation process", "2000 Per Incident"],
];

export const TERMINATION =
  "The Company reserves the right to terminate his/ her employment without any notice. If an employee commits any breach of the Code of Conduct and Disciplinary Procedures or his conduct is detrimental to the interests of the Company his/her services will be terminated without any notice or payment in lieu thereof.";

export const ASSET_DECLARATION =
  "I am giving the declaration that I will obey the Dress Code Policy, Attendance Policy, and Leave Policy as per the Principal Employer. I again declare that before leaving the job I will give writing to my reporting authority as well as serve the Notice period of 1 Month and return all the Office Assets issued to me in perfect condition for clearance purpose.";

export const FALSE_INFORMATION =
  "If the information given by me is proved false / not true at any point of time, I will have to face punishment as per any provision of Law for the time being in force as well as the benefit availed of by me or the benefit accrued to me shall be summarily cancelled.";

export const PUNISHMENTS = ["Salary hold", "Legal action", "Penalty"];
