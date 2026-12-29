
import mongoose from "mongoose";
import { EMPLOYMENT_TYPES } from "../config/workOptions.js";
import { COMPANY_CODES } from "../config/companies.js";

const { Schema } = mongoose;

// Reusable address structure
const addressSchema = new Schema(
  {
    address: String,
    city: String,
    district: String,
    state: String,
    pin: String,
    phoneNo: String,
  },
  { _id: false }
);

const educationSchema = new Schema(
  {
    institution: String,
    degreeExamPassed: String,
    from: String,
    to: String,
    durationOfCourse: String,
    majorSubject: String,
    percentageOfMarks: String,

    // The certificate's entry in uploadedDocuments
    certificateDocumentId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
  },
  { _id: false }
);

// Training and membership
const trainingSchema = new Schema(
  {
    institution: String,
    natureOfTrainingMembership: String,
    durationOfTraining: String,
  },
  { _id: false }
);

// Languages
const languageSchema = new Schema(
  {
    language: String,
    speak: Boolean,
    read: Boolean,
    write: Boolean,
  },
  { _id: false }
);

// Previous employment
const previousEmploymentSchema = new Schema(
  {
    employerName: String,
    address: String,
    from: String,
    to: String,
    lastSalaryDrawnCTC: String,
    natureOfWork: String,
    reasonForLeaving: String,
  },
  { _id: false }
);

// Family details
const familyMemberSchema = new Schema(
  {
    name: String,
    dob: String,
    sex: String,
    qualification: String,
    occupation: String,
    address: String,
    relationship: String,
    dateOfMarriage: String,
  },
  { _id: false }
);

// Identity document details
const identityDocumentSchema = new Schema(
  {
    documentType: {
      type: String,
      enum: [ "Aadhaar Card","PAN Card", "Passport", "Driving License"],
    },
    idNumber: String,
    dateOfIssue: String,
    validUpto: String,
    placeOfIssue: String,
    countryOfIssue: String,
  },
  { _id: false }
);

// Uploaded document information
const uploadedDocumentSchema = new Schema(
  {
    documentName: String,
    fileName: String,
    filePath: String,
    uploadedAt: Date,
    status: {
      type: String,
      enum: ["PENDING", "UPLOADED", "VERIFIED", "REJECTED"],
      default: "PENDING",
    },
    remarks: String,
  }
);

// Every document HQ rejected, kept after the document itself is replaced
const documentRejectionSchema = new Schema(
  {
    documentId: Schema.Types.ObjectId,
    documentName: String,
    remarks: String,
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { _id: false }
);

// Joining document checklist (Page 1)
const joiningChecklistSchema = new Schema(
  {
    joiningForm: Boolean,
    employeeDetailsServiceRecord: Boolean,
    termsAndConditionAcceptance: Boolean,
    annexure1: Boolean,
    penaltiesAndPunishmentAcceptance: Boolean,
    ppeAndUniformAcceptance: Boolean,
    acceptanceOfPolicies: Boolean,
    exitForm: Boolean,
    employeeDocuments: Boolean,
    aadhaarCardCopy: Boolean,
    panCardCopy: Boolean,
    passportPhotographs: Boolean,
    bankDetailProof: Boolean,
    educationCertificateCopy: Boolean,
    medicalFitnessCertificate: Boolean,
    policeVerification: Boolean,
    selfDeclaration: Boolean,
    offerLetterAcceptanceCopy: Boolean,
    inductionRegistrationFeeStructure: Boolean,
    salaryBreakupSheet: Boolean,
    annexureDetails: Boolean,
    leaveCriteria: Boolean,
  },
  { _id: false }
);

// Office assets / PPE
const assetSchema = new Schema(
  {
    product: String,
    size: String,
    pair: String,
    status: String,
    confirmation: String,
  },
  { _id: false }
);

// Corrections, transfers and exits after approval, oldest first
const historySchema = new Schema(
  {
    type: {
      type: String,
      enum: ["EDIT", "TRANSFER", "EXIT", "EXIT_CANCELLED", "REJOINED"],
      required: true,
    },
    date: { type: String, default: "" }, // when it takes effect, YYYY-MM-DD
    note: { type: String, default: "" },
    changes: [{ _id: false, label: String, from: String, to: String }],
    previousJob: {
      type: new Schema(
        { company: String, clientSite: String, siteLocation: String, designation: String },
        { _id: false }
      ),
      default: undefined,
    },
    by: { type: Schema.Types.ObjectId, ref: "Admin" },
    byName: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const employeeSchema = new Schema(
  {
    // Employee identification
    employeeId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    // The manager or supervisor of this person. HR sets it on the Tasks page.
    reportsTo: { type: Schema.Types.ObjectId, ref: "Employee", default: null },

    plantEmployeeCode: {
  type: String,
  trim: true,
  default: "",
},

    // Personal particulars (Pages 2-3)
    personalDetails: {
    name: {
  type: String,
  required: function () {
    return this.status !== "DRAFT";
  },
  trim: true,
  default: "",
},
      aliases: String,
      fatherMotherSpouseName: String,
      dateOfJoining: Date,
      bloodGroup: String,
      dateOfBirthWords: String,
      dob: Date,
      birthPlace: String,
      state: String,
      nationality: String,
      religion: String,
      category: String,
      identificationMarks: String,
      photograph: String,

      nextKin: {
        name: String,
        relationship: String,
        address: String,
      },
    },

    // Address details
    addresses: {
      present: addressSchema,
      permanent: addressSchema,
    },

    // Education, training and languages
    educationDetails: [educationSchema],
    trainingMemberships: [trainingSchema],
    languagesKnown: [languageSchema],

    // Previous employment
    previousEmployments: [previousEmploymentSchema],

    // Family particulars
    familyDetails: {
      spouse: familyMemberSchema,
      children: [familyMemberSchema],
      parentsAndDependents: [familyMemberSchema],
    },

    // Other details (Page 5)
  otherDetails: {
  identityDocuments: [identityDocumentSchema],
  hobbiesInterests: String,
  awardsAchievements: String,
  personalEmailAddress: String,

  // Declaration below Other Details; needed before submission
  dateOfBirthProofDate: Date,
  declarationAccepted: {
    type: Boolean,
    default: false,
  },

  // Page 5 declaration and signatures
  declarationSignature: {
    type: String,
    default: "",
  },
  declarationDate: {
    type: Date,
    default: null,
  },
  declarationPlace: {
    type: String,
    default: "",
  },

  authorizedSignatoryName: {
    type: String,
    default: "",
  },
  authorizedSignatoryDesignation: {
    type: String,
    default: "",
  },
  authorizedSignatorySignature: {
    type: String,
    default: "",
  },
},
    // Joining / employment information
    employmentDetails: {
  company: {
    type: String,
    enum: COMPANY_CODES,
    required: true,
  },

  joinedAt: String,
  designation: String,
  // Empty for people added before it was asked
  employmentType: { type: String, enum: ["", ...Object.keys(EMPLOYMENT_TYPES)], default: "" },
  clientSite: String,
  siteLocation: String,
  offerLetterDate: Date,
  offerLetterAcceptance: String,
},

    // Joining documents
    joiningChecklist: joiningChecklistSchema,
    uploadedDocuments: [uploadedDocumentSchema],
    documentRejections: [documentRejectionSchema],

    // Terms and policy acceptance (Pages 6-10)
policyAcceptance: {
  // Keep existing fields for compatibility
  termsAndConditions: Boolean,
  leavePolicy: Boolean,
  dutyAndOvertimePolicy: Boolean,
  penaltiesAndPunishmentPolicy: Boolean,
  acceptanceDate: Date,
  employeeSignature: String,

  // Pages 6–7: Terms & Conditions signatures
  termsSignatureAfterSection3: {
    type: String,
    default: "",
  },
  termsSignatureAfterSection7: {
    type: String,
    default: "",
  },

  // Page 9: Salary, Leave and OT policy
  salaryLeaveOtSignature: {
    type: String,
    default: "",
  },
  salaryLeaveOtDate: {
    type: Date,
    default: null,
  },
  salaryLeaveOtPlace: {
    type: String,
    default: "",
  },

  // Page 10: Penalties & Punishment
  penaltiesEmployeeName: {
    type: String,
    default: "",
  },
  penaltiesEmployeeId: {
    type: String,
    default: "",
  },
  penaltiesSignature: {
    type: String,
    default: "",
  },
  penaltiesDate: {
    type: Date,
    default: null,
  },
  penaltiesPlace: {
    type: String,
    default: "",
  },
},

    // PPE and uniform declaration (Page 11)
    assetsIssued: [assetSchema],

   assetDeclaration: {
  receivedDate: Date,

  employeeSignature: {
    type: String,
    default: "",
  },

  employeeName: {
    type: String,
    default: "",
  },

  employeeCode: {
    type: String,
    default: "",
  },

  clientSite: {
    type: String,
    default: "",
  },

  signatureDate: {
    type: Date,
    default: null,
  },

  declarationPlace: {
    type: String,
    default: "",
  },
},

    // Employee declaration (Page 12)
  employeeDeclaration: {
  // Existing declaration fields
  noBribe: Boolean,
  noCriminalCase: Boolean,
  noAlcoholOrDrugs: Boolean,
  declarationDate: Date,
  signature: String,

  // Additional details from original joining kit
  employeeName: {
    type: String,
    default: "",
  },

  parentName: {
    type: String,
    default: "",
  },

  age: {
    type: String,
    default: "",
  },

  residentialAddress: {
    type: String,
    default: "",
  },
},
    // Form submission and HR workflow
    status: {
      type: String,
      enum: [
        "DRAFT",
        "SUBMITTED",
        "UNDER_VERIFICATION",
        "CORRECTION_REQUIRED",
        "APPROVED",
        "REJECTED",
      ],
      default: "DRAFT",
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
    },

    // The last time Site HR sent the form to HQ
    submittedAt: {
      type: Date,
      default: null,
    },

    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
    },

    verifiedAt: {
  type: Date,
  default: null,
},

correctionRemarks: {
  type: String,
  default: "",
},

correctionRequestedBy: {
  type: Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
},

correctionRequestedAt: {
  type: Date,
  default: null,
},

resubmittedBy: {
  type: Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
},
resubmittedAt: {
  type: Date,
  default: null,
},


rejectedBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
},

rejectedAt: {
  type: Date,
  default: null,
},

rejectionReason: {
  type: String,
  trim: true,
  default: "",
},


    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    

approvedWithDocumentException: {
  type: Boolean,
  default: false,
},

approvalExceptionReason: {
  type: String,
  trim: true,
  default: "",
},

approvalExceptionBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
},

approvalExceptionAt: {
  type: Date,
  default: null,
},

    history: [historySchema],

    // Set when someone who left joins again: the joining date and last day of
    // each earlier time here. The dates above are always of the present one.
    earlierService: [{ _id: false, joined: String, left: String }],

    // Only when it differs from the phone number in the address
    whatsappNumber: { type: String, default: "" },

    isActive: {
  type: Boolean,
  default: true,
},

deactivatedAt: {
  type: Date,
  default: null,
},

deactivatedBy: {
  type: Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
},

    verificationRemarks: String,
    approvalDate: {
  type: Date,
  default: null,
},


joiningKitPdfPath: {
  type: String,
  default: "",
},

joiningKitGeneratedAt: {
  type: Date,
  default: null,
},

joiningKitGenerationError: {
  type: String,
  default: "",
},


  },
  {
    timestamps: true,
  }
);

employeeSchema.pre("save", function setSubmittedAt() {
  if (this.isModified("status") && this.status === "SUBMITTED") this.submittedAt = new Date();
});

const Employee = mongoose.model("Employee", employeeSchema);

export default Employee;
