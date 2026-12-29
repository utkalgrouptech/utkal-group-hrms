
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import { EMPLOYMENT_TYPES } from "../data/workOptions";
import { COMPANIES, companyName } from "../data/companies";
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/axios";
import {
  NeededList,
  PARTS,
  PartList,
  finishedParts,
  stillNeeded,
} from "../components/employees/ApplicationParts";
import Icon from "../components/ui/Icon";
import Pill from "../components/ui/Pill";
import EmployeePhoto from "../components/employees/EmployeePhoto";
import EmployeeSignature from "../components/employees/EmployeeSignature";
import EducationCertificate from "../components/employees/EducationCertificate";
import OtherDetailsDeclaration from "../components/employees/OtherDetailsDeclaration";
import { dateInWords } from "../../server/src/utils/dateInWords.js";
import { EDUCATION_CERTIFICATE } from "../utils/documentLabel";
import { useAuth, ROLES } from "../context/AuthContext";
import { todayStr } from "../utils/format";

const INDIA_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

const LANGUAGE_OPTIONS = [
  "Odia",
  "Hindi",
  "English",
  "Bengali",
  "Telugu",
  "Tamil",
  "Kannada",
  "Malayalam",
  "Marathi",
  "Gujarati",
  "Punjabi",
  "Urdu",
  "Assamese",
  "Sanskrit",
  "Nepali",
  "Bhojpuri",
  "French",
  "German",
  "Spanish",
  "Arabic",
  "Chinese",
  "Japanese",
  "Other",
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const GENDERS = ["Male", "Female", "Other"];
const RELATIONSHIPS = [
  "Father", "Mother", "Spouse", "Husband", "Wife", "Son", "Daughter",
  "Brother", "Sister", "Guardian", "Other",
];
const ID_TYPES = ["PAN Card", "Passport", "Driving License"];
const ID_FIELDS = [
  { key: "idNumber", label: "ID No." },
  { key: "dateOfIssue", label: "Date of Issue", type: "date" },
  { key: "validUpto", label: "Valid Upto", type: "date" },
  { key: "placeOfIssue", label: "Place of Issue" },
  { key: "countryOfIssue", label: "Country of Issue" },
];
const ASSET_PRODUCTS = [
  "ID Card",
  "Paint",
  "Shirt",
  "Safety Shoe",
  "Safety Helmet",
  "Safety Goggles",
  "Safety Mask",
  "",
];


// Taken with the camera and the signature pad, in their own sections.
const PHOTOGRAPH = "Photograph";
const SIGNATURE = "Employee Signature";
const CAPTURED_DOCUMENTS = [PHOTOGRAPH, SIGNATURE];

const REQUIRED_DOCUMENT_NAMES = [
  "Aadhaar Front",
  "Aadhaar Back",
  PHOTOGRAPH,
  "Bank Details",
  "Self Declaration",
  SIGNATURE,
];

const DOCUMENT_NAMES = [
  ...REQUIRED_DOCUMENT_NAMES,
  "PAN Card",
  "Passport Copy",
  "Driving Licence",
  "Medical Fitness Certificate",
  "Police Verification",
  "Offer Letter Acceptance",
  "Experience / Relieving Letter",
  "Other Certificate",
];


// Keeps each education row, and the file chosen in it, together on the page.
let lastRowKey = 0;
const newRowKey = () => ++lastRowKey;

const initialForm = {
  personalDetails: {
    name: "",
    aliases: "",
    fatherMotherSpouseName: "",
    dateOfJoining: "",
    bloodGroup: "",
    dateOfBirthWords: "",
    dob: "",
    birthPlace: "",
    state: "",
    nationality: "Indian",
    religion: "",
    category: "",
    identificationMarks: "",
    photograph: "",
    nextKin: { name: "", relationship: "", address: "" },
  },
  addresses: {
    present: {
      address: "", city: "", district: "", state: "", pin: "", phoneNo: "",
    },
    permanent: {
      address: "", city: "", district: "", state: "", pin: "", phoneNo: "",
    },
  },
  educationDetails: [],
  trainingMemberships: [],
  languagesKnown: [],
  previousEmployments: [],
  familyDetails: {
    spouse: {
      name: "", dob: "", dateOfMarriage: "", sex: "",
      qualification: "", occupation: "",
    },
    children: [],
    parentsAndDependents: [],
  },
  otherDetails: {
    identityDocuments: [],
    hobbiesInterests: "",
    awardsAchievements: "",
    personalEmailAddress: "",
    dateOfBirthProofDate: "",
    declarationAccepted: false,
  },
  employmentDetails: {
    company: "",
    joinedAt: "",
    designation: "",
    employmentType: "",
    clientSite: "",
    siteLocation: "",
    offerLetterDate: "",
    offerLetterAcceptance: false,
  },
  policyAcceptance: {
    termsAndConditions: false,
    leavePolicy: false,
    dutyAndOvertimePolicy: false,
    penaltiesAndPunishmentPolicy: false,
    acceptanceDate: "",
    employeeSignature: "",
    penaltiesEmployeeId: "",
  },
  assetsIssued: [],
  assetDeclaration: {
    receivedDate: "",
    employeeSignature: "",
    employeeName: "",
    employeeCode: "",
    clientSite: "",
  },
  employeeDeclaration: {
    noBribe: false,
    noCriminalCase: false,
    noAlcoholOrDrugs: false,
    declarationDate: "",
    signature: "",
    parentName: "",
    age: "",
    residentialAddress: "",
  },
};

const inputClass = "input !px-3.5 !py-2.5";

const labelClass =
  "mb-1.5 block text-[13px] font-medium text-ink-600 dark:text-ink-300";

function mergeWithDefaults(defaults, saved) {
  if (Array.isArray(defaults)) {
    return Array.isArray(saved) ? saved : defaults;
  }

  if (defaults && typeof defaults === "object") {
    const result = { ...defaults };

    Object.keys(defaults).forEach((key) => {
      if (saved && saved[key] !== undefined) {
        result[key] = mergeWithDefaults(defaults[key], saved[key]);
      }
    });

    return result;
  }

  return saved !== undefined && saved !== null ? saved : defaults;
}

function normalizeDates(value) {
  if (Array.isArray(value)) return value.map(normalizeDates);

  if (value && typeof value === "object") {
    const result = {};

    Object.entries(value).forEach(([key, item]) => {
      result[key] =
        typeof item === "string" && /^\d{4}-\d{2}-\d{2}T/.test(item)
          ? item.slice(0, 10)
          : normalizeDates(item);
    });

    return result;
  }

  return value;
}

function Section({ title, note, badge, children }) {
  return (
    <section className="card">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="card-title">{title}</h2>
          {note && <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-300">{note}</p>}
        </div>
        {badge && <Pill tone={badge === "Required" ? "orange" : "gray"}>{badge}</Pill>}
      </div>

      <div className="space-y-5 p-5">
        {children}
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder = "",
  disabled = false,
  max,
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required && <span className="ml-1 text-red-600 dark:text-red-400">*</span>}
      </label>
      <input
        id={id}
        type={type}
        className={inputClass}
        value={value ?? ""}
        required={required}
        placeholder={placeholder}
        disabled={disabled}
        max={max}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  disabled = false,
  placeholder,
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select
        id={id}
        className={inputClass}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">
          {placeholder || `Choose ${label.toLowerCase()}`}
        </option>
        {options.map((option) => (
          <option key={option.value ?? option} value={option.value ?? option}>
            {option.label ?? option}
          </option>
        ))}
      </select>
    </div>
  );
}

function TextArea({ label, value, onChange, rows = 3 }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <textarea
        id={id}
        rows={rows}
        className={inputClass}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function CheckField({ label, checked, onChange }) {
  return (
    <label className="group flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 p-4 transition-all hover:border-brand-300 hover:bg-brand-50/30">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 cursor-pointer rounded border-ink-200 dark:border-ink-700 text-brand-600 focus:ring-brand-500 dark:text-brand-300"
      />

      <span className="text-sm leading-6 text-ink-700 dark:text-ink-200 group-hover:text-ink-900 dark:group-hover:text-white">
        {label}
      </span>
    </label>
  );
}

function RepeatableSection({
  title,
  items,
  fields,
  onAdd,
  onRemove,
  onChange,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-medium text-ink-800 dark:text-ink-100">{title}</h3>
        <button
          type="button"
          onClick={onAdd}
         className="btn-primary !px-4 !py-2.5"
        >
          + Add {title}
        </button>
      </div>

      {items.length === 0 && (
        <p className="rounded-lg bg-ink-50 dark:bg-ink-800/50 p-4 text-sm text-ink-500 dark:text-ink-300">
          Nothing added yet. Use “Add {title}” if this section applies.
        </p>
      )}

      {items.map((item, index) => (
        <div
          key={index}
          className="space-y-5 rounded-xl border border-ink-200 dark:border-ink-700 bg-ink-50/50 dark:bg-ink-800/30 p-5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-ink-700 dark:text-ink-200">
              {title} #{index + 1}
            </h4>
            <button
              type="button"
              onClick={() => onRemove(index)}
              className="text-sm font-medium text-red-600 hover:text-red-700 dark:text-red-400"
            >
              Remove
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {fields.map((field) => (
              <div key={field.key}>
                {field.options ? (
                  <SelectField
                    label={field.label}
                    value={item[field.key]}
                    options={field.options}
                    onChange={(value) =>
                      onChange(index, field.key, value)
                    }
                  />
                ) : (
                  <Field
                    label={field.label}
                    type={field.type || "text"}
                    value={item[field.key]}
                    onChange={(value) =>
                      onChange(index, field.key, value)
                    }
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function EmployeeApplication() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const editEmployeeId = searchParams.get("id");

  const isSiteHR = user?.role === ROLES.HR;
  const isAdmin =
    user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN;

  const [form, setForm] = useState(initialForm);
  const [part, setPart] = useState("job");
  const [savedAt, setSavedAt] = useState(null);
  const top = useRef(null);
  const [openJoiningSection, setOpenJoiningSection] = useState(null);
  const [saving, setSaving] = useState(false);
  const [restoringDraft, setRestoringDraft] = useState(true);
  const [message, setMessage] = useState("");
  const [declarationMissing, setDeclarationMissing] = useState(false);
  const [employeeId, setEmployeeId] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState({});
  const [uploadedDocuments, setUploadedDocuments] = useState([]);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState("");


  const [isPrintMode, setIsPrintMode] = useState(false);

const [localSignaturePreviewUrl, setLocalSignaturePreviewUrl] =
  useState("");

useEffect(() => {
  const signatureFile = selectedFiles[SIGNATURE];

  if (!signatureFile || !signatureFile.type.startsWith("image/")) {
    setLocalSignaturePreviewUrl("");
    return;
  }

  const previewUrl = URL.createObjectURL(signatureFile);

  setLocalSignaturePreviewUrl(previewUrl);

  return () => {
    URL.revokeObjectURL(previewUrl);
  };
}, [selectedFiles[SIGNATURE]]);

const employeeSignaturePreviewUrl =
  localSignaturePreviewUrl || signaturePreviewUrl;


  const [company, setCompany] = useState(user?.assignedCompany || "");
  const [correctionRemarks, setCorrectionRemarks] = useState("");
  const [site, setSite] = useState(user?.assignedSite || "");

  const goTo = (key) => {
    setPart(key);
    setMessage("");
    // Each part starts at its first field
    setTimeout(() => top.current?.scrollIntoView({ block: "start" }), 0);
  };

  const updateSection = (section, field, value) => {
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value,
      },
    }));
  };

  const updateNested = (section, parent, field, value) => {
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [parent]: {
          ...previous[section][parent],
          [field]: value,
        },
      },
    }));
  };

  const updateIdentity = (documentType, field, value) => {
    setForm((previous) => {
      const documents = previous.otherDetails.identityDocuments;
      const exists = documents.some((doc) => doc.documentType === documentType);

      return {
        ...previous,
        otherDetails: {
          ...previous.otherDetails,
          identityDocuments: exists
            ? documents.map((doc) =>
                doc.documentType === documentType ? { ...doc, [field]: value } : doc
              )
            : [...documents, { documentType, [field]: value }],
        },
      };
    });
  };

  const updateArray = (section, index, field, value) => {
    setForm((previous) => ({
      ...previous,
      [section]: previous[section].map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addArray = (section, blankItem) => {
    setForm((previous) => ({
      ...previous,
      [section]: [...previous[section], blankItem],
    }));
  };

  const removeArray = (section, index) => {
    setForm((previous) => ({
      ...previous,
      [section]: previous[section].filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));
  };

  const updateFamilyArray = (section, index, field, value) => {
    setForm((previous) => ({
      ...previous,
      familyDetails: {
        ...previous.familyDetails,
        [section]: previous.familyDetails[section].map(
          (item, itemIndex) =>
            itemIndex === index ? { ...item, [field]: value } : item
        ),
      },
    }));
  };

  const addFamilyArray = (section, blankItem) => {
    setForm((previous) => ({
      ...previous,
      familyDetails: {
        ...previous.familyDetails,
        [section]: [...previous.familyDetails[section], blankItem],
      },
    }));
  };

  const removeFamilyArray = (section, index) => {
    setForm((previous) => ({
      ...previous,
      familyDetails: {
        ...previous.familyDetails,
        [section]: previous.familyDetails[section].filter(
          (_, itemIndex) => itemIndex !== index
        ),
      },
    }));
  };

  // Load a selected Draft or Correction Required application.
  useEffect(() => {
    let active = true;

    const loadEmployee = async () => {
      if (!user) {
        setRestoringDraft(false);
        return;
      }

      if (!editEmployeeId) {
        setRestoringDraft(false);
        return;
      }

      try {
        const response = await api.get(`/employees/${editEmployeeId}`);

        if (!active) return;

        const employee = response.data?.employee;

        if (
          !employee?._id ||
          !["DRAFT", "CORRECTION_REQUIRED"].includes(employee.status)
        ) {
          setMessage(
            "This application cannot be edited in its current status."
          );
          return;
        }

        setEmployeeId(employee._id);
        setCorrectionRemarks(
          employee.status === "CORRECTION_REQUIRED"
            ? employee.correctionRemarks || "Please check the application."
            : ""
        );

        const saved = normalizeDates(mergeWithDefaults(initialForm, employee));

        setForm({
          ...saved,
          educationDetails: saved.educationDetails.map((item) => ({
            ...item,
            rowKey: newRowKey(),
          })),
          // Stored as true/false, but the form shows Yes/No.
          languagesKnown: saved.languagesKnown.map((language) => ({
            ...language,
            speak: language.speak ? "Yes" : "No",
            read: language.read ? "Yes" : "No",
            write: language.write ? "Yes" : "No",
          })),
        });

        setCompany(
          employee.employmentDetails?.company ||
            user.assignedCompany ||
            ""
        );

        setSite(
          employee.employmentDetails?.clientSite ||
            user.assignedSite ||
            ""
        );

        const docsResponse = await api.get(
          `/employees/${employee._id}/documents`
        );

        if (!active) return;

        setUploadedDocuments(
          Array.isArray(docsResponse.data?.documents)
            ? docsResponse.data.documents
            : []
        );
      } catch (error) {
        if (active) {
          setMessage(
            error.response?.data?.message ||
              "Could not load this employee application."
          );
        }
      } finally {
        if (active) setRestoringDraft(false);
      }
    };

    loadEmployee();

    return () => {
      active = false;
    };
  }, [editEmployeeId, user]);

const getEmployeePayload = () => ({
  ...form,

  personalDetails: {
    ...form.personalDetails,
    name: form.personalDetails.name.trim(),
    dateOfBirthWords: dateInWords(form.personalDetails.dob),
  },

  // The row key and the chosen file are only for this page.
  educationDetails: form.educationDetails.map(
    ({ rowKey, certificateFile, ...education }) => education
  ),

  languagesKnown: form.languagesKnown.map((language) => ({
    ...language,
    speak: language.speak === "Yes" || language.speak === true,
    read: language.read === "Yes" || language.read === true,
    write: language.write === "Yes" || language.write === true,
  })),

  // Every listed product is saved, including rows nobody has typed in yet.
  assetsIssued: ASSET_PRODUCTS.map((product, index) => ({
    product,
    ...(form.assetsIssued[index] || {}),
  })).filter((asset) => Object.values(asset).some(Boolean)),

  employmentDetails: {
    ...form.employmentDetails,
    company,
    clientSite: site.trim(),
    joinedAt: form.personalDetails.dateOfJoining || "",
  },
});

  // Create a new Draft or update an existing application.
  const saveEmployeeRecord = async () => {
    const payload = getEmployeePayload();

    if (employeeId) {
      const response = await api.put(
        `/employees/${employeeId}`,
        payload
      );

      return response.data?.employee;
    }

    const response = await api.post("/employees", payload);
    const newEmployee = response.data?.employee;

    if (!newEmployee?._id) {
      throw new Error(
        "Employee record was not created successfully."
      );
    }

    setEmployeeId(newEmployee._id);

    return newEmployee;
  };

  // Upload all selected files one by one.
  const uploadSelectedDocuments = async (targetEmployeeId) => {
    const pendingUploads = DOCUMENT_NAMES.filter(
      (documentName) => selectedFiles[documentName]
    );

    for (const documentName of pendingUploads) {
      const file = selectedFiles[documentName];

      if (!file) continue;


      const formData = new FormData();
      formData.append("documentName", documentName);
      formData.append("document", file);

      const response = await api.post(
        `/employees/${targetEmployeeId}/documents`,
        formData
      );

      if (response.data?.document) {
        setUploadedDocuments((previous) => [
          // The server deletes the unreviewed copy that was replaced.
          ...previous.filter(
            (doc) =>
              doc.documentName !== documentName || doc.status !== "UPLOADED"
          ),
          response.data.document,
        ]);
      }

      setSelectedFiles((previous) => ({
        ...previous,
        [documentName]: null,
      }));
    }
  };

  // Save Draft. Incomplete details and missing documents are allowed.
  const handleSaveDraft = async () => {
    setMessage("");

    if (!form.personalDetails.name.trim()) {
      setMessage("Please enter the employee's full name.");
      return;
    }

    if (!COMPANIES.some((item) => item.code === company)) {
      setMessage("Please choose a company.");
      return;
    }

    if (!site.trim()) {
      setMessage("Please enter the client site.");
      return;
    }

    try {
      setSaving(true);

      const employee = await saveEmployeeRecord();

      if (!employee?._id) {
        throw new Error("Could not save employee details.");
      }

      await uploadSelectedDocuments(employee._id);
      await uploadEducationCertificates(employee._id);

      setSavedAt(new Date());
      setMessage(
        editEmployeeId
          ? "Changes saved."
          : "Employee application and selected documents saved successfully as Draft."
      );
    } catch (error) {
      setMessage(
        error.response?.data?.message ||
          error.message ||
          "Could not save the employee application."
      );
    } finally {
      setSaving(false);
    }
  };

  // Take back a wrong upload that HQ has not reviewed.
  const removeDocument = async (doc) => {
    if (!window.confirm(`Remove ${doc.documentName}? The uploaded file is deleted.`)) return;

    try {
      setSaving(true);
      setMessage("");
      await api.delete(`/employees/${employeeId}/documents/${doc._id}`);
      setUploadedDocuments((previous) => previous.filter((item) => item._id !== doc._id));
      setMessage(`${doc.documentName} removed.`);
    } catch (error) {
      setMessage(
        error.response?.data?.message || `Could not remove ${doc.documentName}.`
      );
    } finally {
      setSaving(false);
    }
  };

  const employeeSignatureDocument = uploadedDocuments.findLast(
  (doc) =>
    doc.documentName === SIGNATURE &&
    ["UPLOADED", "VERIFIED"].includes(doc.status)
);

useEffect(() => {
  let objectUrl;
  let cancelled = false;

  const loadSignaturePreview = async () => {
    if (!employeeId || !employeeSignatureDocument?._id) {
      setSignaturePreviewUrl("");
      return;
    }

    try {
      const response = await api.get(
        `/employees/${employeeId}/documents/${employeeSignatureDocument._id}/preview`,
        {
          responseType: "blob",
        }
      );

      // An older signature may be a PDF, which cannot be shown here.
      if (cancelled || !response.data.type.startsWith("image/")) return;

      objectUrl = URL.createObjectURL(response.data);
      setSignaturePreviewUrl(objectUrl);
    } catch (error) {
      console.error("Signature preview error:", error);
      if (!cancelled) {
        setSignaturePreviewUrl("");
      }
    }
  };

  loadSignaturePreview();

  return () => {
    cancelled = true;

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  };
}, [employeeId, employeeSignatureDocument?._id]);

// Upload every education certificate that was chosen but not uploaded yet.
// Returns the education entries, linked to their certificates.
const uploadEducationCertificates = async (targetEmployeeId) => {
  const entries = [...form.educationDetails];

  for (const [index, entry] of entries.entries()) {
    if (!entry.certificateFile) continue;

    const formData = new FormData();
    formData.append("documentName", EDUCATION_CERTIFICATE);
    formData.append("educationIndex", String(index));
    formData.append("document", entry.certificateFile);

    const { data } = await api.post(
      `/employees/${targetEmployeeId}/documents`,
      formData
    );

    entries[index] = {
      ...entry,
      certificateFile: null,
      certificateDocumentId: data.document._id,
    };
    setForm((previous) => ({ ...previous, educationDetails: [...entries] }));
    setUploadedDocuments((previous) => [
      // The server deletes an unreviewed certificate when it is replaced.
      ...previous.filter(
        (doc) =>
          doc._id !== entry.certificateDocumentId || doc.status !== "UPLOADED"
      ),
      data.document,
    ]);
  }

  return entries;
};

const handleEducationCertificateUpload = async () => {
  if (!form.personalDetails.name.trim()) {
    setMessage("Please enter the employee's full name.");
    return;
  }

  try {
    setSaving(true);
    setMessage("");

    const employee = await saveEmployeeRecord();
    await uploadEducationCertificates(employee._id);

    setMessage("Education certificate uploaded successfully.");
  } catch (error) {
    setMessage(
      error.response?.data?.message ||
        "Could not upload education certificate."
    );
  } finally {
    setSaving(false);
  }
};


const handleSubmit = async () => {
  
  try {
    setSaving(true);
    setMessage("");

    const payload = getEmployeePayload();

    if (!payload.personalDetails?.name?.trim()) {
      setMessage("Please enter employee full name");
      return;
    }

    if (!payload.otherDetails.declarationAccepted) setDeclarationMissing(true);

    // Open the first part that is not finished and say what is missing
    if (needed.length) {
      goTo(needed[0][0]);
      setMessage(`Still needed: ${needed.map(([, label]) => label).join(", ")}.`);
      return;
    }

    // Certificates belong to an education entry, so save those first.
    let targetEmployeeId = employeeId;
    if (form.educationDetails.some((item) => item.certificateFile)) {
      targetEmployeeId = (await saveEmployeeRecord())._id;
      const entries = await uploadEducationCertificates(targetEmployeeId);
      payload.educationDetails = payload.educationDetails.map((item, index) => ({
        ...item,
        certificateDocumentId: entries[index].certificateDocumentId,
      }));
    }

    const formData = new FormData();

    formData.append("employeeData", JSON.stringify(payload));

    const pendingDocuments = Object.entries(selectedFiles).filter(
      ([, file]) => file instanceof File
    );

    const documentNames = pendingDocuments.map(([name]) => name);

    formData.append("documentNames", JSON.stringify(documentNames));

    pendingDocuments.forEach(([, file]) => {
      formData.append("documents", file);
    });

    let response;

    if (targetEmployeeId) {
      response = await api.patch(
        `/employees/${targetEmployeeId}/submit-joining`,
        formData
      );
    } else {
      response = await api.post(
        "/employees/submit-joining",
        formData
      );
    }

    setMessage(
      response.data.message ||
      "Employee application submitted successfully"
    );

    navigate("/employees");
  } catch (error) {
    console.error("Submit Error:", error);

    const missing = error.response?.data?.missingDocuments;
    setMessage(
      (error.response?.data?.message ||
        "Failed to submit employee application") +
        (missing ? `. Missing: ${missing.join(", ")}.` : "")
    );
  } finally {
    setSaving(false);
  }
};


  const needed = stillNeeded({
    form,
    company,
    site,
    requiredDocuments: REQUIRED_DOCUMENT_NAMES,
    hasDocument: (name) =>
      Boolean(selectedFiles[name]) ||
      uploadedDocuments.some(
        (doc) => doc.documentName === name && ["UPLOADED", "VERIFIED"].includes(doc.status)
      ),
  });
  const position = PARTS.findIndex(([key]) => key === part);
  const previousPart = PARTS[position - 1];
  const nextPart = PARTS[position + 1];

  if (restoringDraft) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600 dark:border-ink-700" />
          <p className="text-sm font-medium text-ink-600 dark:text-ink-300">
            Loading employee application...
          </p>
        </div>
      </div>
    );
  }

  // Never show a blank form here: saving it would create a second employee.
  if (editEmployeeId && !employeeId) {
    return (
      <div className="space-y-5">
        <PageHeader title="Edit Employee Details" />
        <Notice>{message}</Notice>
        <button
          type="button"
          onClick={() => navigate("/employees")}
          className="btn-outline"
        >
          Back to Employees
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={editEmployeeId ? "Edit Employee Details" : "Add New Employee"}
        subtitle={[form.personalDetails.name, site].filter(Boolean).join(", ") || "Employee joining form"}
      >
        {savedAt && (
          <span className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-[#1F6B1C] dark:text-green-300">
            <Icon name="tick" size={16} /> Saved at{" "}
            {savedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
          </span>
        )}
        <button
          type="button"
          onClick={() => navigate("/employees")}
          className="btn-outline"
        >
          Back to Employees
        </button>
      </PageHeader>

      {correctionRemarks && (
        <div
          role="note"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
        >
          <strong>Correction needed:</strong>{" "}
          <span className="whitespace-pre-line">{correctionRemarks}</span>
          <ul className="mt-2 list-disc pl-5">
            {uploadedDocuments
              .filter(
                (doc) =>
                  doc.status === "REJECTED" &&
                  !uploadedDocuments.some(
                    (other) =>
                      other.documentName === doc.documentName &&
                      ["UPLOADED", "VERIFIED"].includes(other.status)
                  )
              )
              .map((doc) => (
                <li key={doc._id}>
                  {doc.documentName}: {doc.remarks || "rejected"} — please
                  upload it again.
                </li>
              ))}
          </ul>
        </div>
      )}

      <div ref={top} className="grid scroll-mt-20 grid-cols-1 items-start gap-4 xl:grid-cols-[250px_minmax(0,1fr)_260px]">
        <PartList part={part} done={finishedParts(form, needed)} onSelect={goTo} />

        <div className="min-w-0 space-y-4">
      {part === "job" && <Section title="Job details" note="Where and as what this person will work" badge="Required">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SelectField
            label="Company"
            value={company}
            onChange={setCompany}
            options={COMPANIES.map(({ code, name }) => ({ value: code, label: name }))}
            disabled={isSiteHR}
          />

          <Field
            label="Client Site"
            value={site}
            onChange={setSite}
            disabled={isSiteHR}
            placeholder="Enter the assigned client site"
          />

          <Field
            label="Designation"
            required
            value={form.employmentDetails.designation}
            onChange={(value) =>
              updateSection("employmentDetails", "designation", value)
            }
            placeholder="Enter employee designation"
          />

          <SelectField
            label="Employment type *"
            value={form.employmentDetails.employmentType}
            onChange={(value) =>
              updateSection("employmentDetails", "employmentType", value)
            }
            options={Object.entries(EMPLOYMENT_TYPES).map(([value, label]) => ({ value, label }))}
            placeholder="Choose the employment type"
          />

          <Field
            label="Site Location"
            value={form.employmentDetails.siteLocation}
            onChange={(value) =>
              updateSection("employmentDetails", "siteLocation", value)
            }
          />

          <Field
            label="Offer Letter Date"
            type="date"
            value={form.employmentDetails.offerLetterDate}
            onChange={(value) =>
              updateSection("employmentDetails", "offerLetterDate", value)
            }
          />

          <CheckField
            label="Offer letter has been accepted"
            checked={form.employmentDetails.offerLetterAcceptance}
            onChange={(value) =>
              updateSection(
                "employmentDetails",
                "offerLetterAcceptance",
                value
              )
            }
          />
        </div>

        {isSiteHR && (
          <p className="text-xs text-ink-500 dark:text-ink-300">
            Your company and site are set by your administrator.
          </p>
        )}

        {isAdmin && (
          <p className="text-xs text-ink-500 dark:text-ink-300">
            Choose the company and client site where this employee will work.
          </p>
        )}
      </Section>}

      {part === "personal" && <Section title="Personal details" note="As written on the Aadhaar card" badge="Required">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field
            label="Employee Full Name"
            required
            value={form.personalDetails.name}
            onChange={(v) => updateSection("personalDetails", "name", v)}
          />

          <Field
            label="Aliases (if any)"
            value={form.personalDetails.aliases}
            onChange={(v) => updateSection("personalDetails", "aliases", v)}
          />

          <Field
            label="Father / Mother / Spouse Name"
            value={form.personalDetails.fatherMotherSpouseName}
            onChange={(v) =>
              updateSection("personalDetails", "fatherMotherSpouseName", v)
            }
          />

          <Field
            label="Date of Joining"
            required
            type="date"
            value={form.personalDetails.dateOfJoining}
            onChange={(v) =>
              updateSection("personalDetails", "dateOfJoining", v)
            }
          />

          <SelectField
            label="Blood Group"
            value={form.personalDetails.bloodGroup}
            onChange={(v) =>
              updateSection("personalDetails", "bloodGroup", v)
            }
            options={BLOOD_GROUPS}
          />

          <Field
            label="Date of Birth"
            required
            type="date"
            max={todayStr()}
            value={form.personalDetails.dob}
            onChange={(v) => updateSection("personalDetails", "dob", v)}
          />

          <Field
            label="Date of Birth (in words)"
            value={dateInWords(form.personalDetails.dob)}
            disabled
            placeholder="Filled in from the date of birth"
          />

          <Field
            label="Place of Birth"
            value={form.personalDetails.birthPlace}
            onChange={(v) =>
              updateSection("personalDetails", "birthPlace", v)
            }
          />

          <SelectField
            label="State"
            value={form.personalDetails.state}
            onChange={(v) => updateSection("personalDetails", "state", v)}
            options={INDIA_STATES}
          />

          <Field
            label="Nationality"
            value={form.personalDetails.nationality}
            onChange={(v) =>
              updateSection("personalDetails", "nationality", v)
            }
          />

          <SelectField
            label="Religion"
            value={form.personalDetails.religion}
            onChange={(v) =>
              updateSection("personalDetails", "religion", v)
            }
            options={[
              "Hindu", "Muslim", "Christian", "Sikh",
              "Buddhist", "Jain", "Other", "Prefer not to say",
            ]}
          />

          <SelectField
            label="Category"
            value={form.personalDetails.category}
            onChange={(v) =>
              updateSection("personalDetails", "category", v)
            }
            options={[
              "General", "SC", "ST", "OBC", "EWS",
              "Other", "Prefer not to say",
            ]}
          />

          <Field
            label="Identification Marks"
            value={form.personalDetails.identificationMarks}
            onChange={(v) =>
              updateSection("personalDetails", "identificationMarks", v)
            }
          />

          <Field
            label="Photograph Reference (if applicable)"
            value={form.personalDetails.photograph}
            onChange={(v) =>
              updateSection("personalDetails", "photograph", v)
            }
          />
        </div>

        <div className="border-t border-ink-100 dark:border-ink-800 pt-5">
          <h3 className="mb-4 font-semibold">
            Emergency Contact / Next of Kin
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Contact Person Name"
              value={form.personalDetails.nextKin.name}
              onChange={(v) =>
                updateNested("personalDetails", "nextKin", "name", v)
              }
            />

            <SelectField
              label="Relationship"
              value={form.personalDetails.nextKin.relationship}
              onChange={(v) =>
                updateNested(
                  "personalDetails",
                  "nextKin",
                  "relationship",
                  v
                )
              }
              options={RELATIONSHIPS}
            />

            <div className="md:col-span-2">
              <TextArea
                label="Contact Person Address"
                value={form.personalDetails.nextKin.address}
                onChange={(v) =>
                  updateNested("personalDetails", "nextKin", "address", v)
                }
              />
            </div>
          </div>
        </div>
      </Section>}

      {part === "address" && <Section title="Address" note="The phone number of the present address is needed" badge="Required">
        {["present", "permanent"].map((type) => (
          <div
            key={type}
            className="space-y-4 rounded-xl border border-ink-200 dark:border-ink-700 p-4"
          >
            <h3 className="font-semibold capitalize text-ink-800 dark:text-ink-100">
              {type} Address
            </h3>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <TextArea
                  label="Full Address"
                  value={form.addresses[type].address}
                  onChange={(v) =>
                    updateNested("addresses", type, "address", v)
                  }
                />
              </div>

              <Field
                label="City"
                value={form.addresses[type].city}
                onChange={(v) =>
                  updateNested("addresses", type, "city", v)
                }
              />

              <Field
                label="District"
                value={form.addresses[type].district}
                onChange={(v) =>
                  updateNested("addresses", type, "district", v)
                }
              />

              <SelectField
                label="State"
                value={form.addresses[type].state}
                onChange={(v) =>
                  updateNested("addresses", type, "state", v)
                }
                options={INDIA_STATES}
              />

              <Field
                label="PIN Code"
                value={form.addresses[type].pin}
                onChange={(v) =>
                  updateNested("addresses", type, "pin", v)
                }
              />

              <Field
                label="Phone Number"
                required={type === "present"}
                value={form.addresses[type].phoneNo}
                onChange={(v) =>
                  updateNested("addresses", type, "phoneNo", v)
                }
              />
            </div>
          </div>
        ))}
      </Section>}

    
{part === "education" && <Section title="Education" note="Start with the highest qualification" badge="Optional">
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-500 dark:text-ink-300">
        Add education details and upload the corresponding certificate.
      </p>

      <button
        type="button"
        onClick={() =>
          addArray("educationDetails", {
            institution: "",
            degreeExamPassed: "",
            from: "",
            to: "",
            durationOfCourse: "",
            majorSubject: "",
            percentageOfMarks: "",
            certificateDocumentId: null,
            certificateFile: null,
            rowKey: newRowKey(),
          })
        }
        className="btn-primary !px-4 !py-2.5"
      >
        + Add Education
      </button>
    </div>

    {form.educationDetails.length === 0 && (
      <p className="rounded-lg bg-ink-50 dark:bg-ink-800/50 p-4 text-sm text-ink-500 dark:text-ink-300">
        No education details added yet.
      </p>
    )}

    {form.educationDetails.map((item, index) => (
      <div
        key={item.rowKey}
        className="space-y-4 rounded-xl border border-ink-200 dark:border-ink-700 p-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-ink-800 dark:text-ink-100">
            Education #{index + 1}
          </h3>

          <button
            type="button"
            onClick={() => removeArray("educationDetails", index)}
            className="text-sm font-medium text-red-600 dark:text-red-400"
          >
            Remove
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            ["institution", "School / Institute / University"],
            ["degreeExamPassed", "Degree / Exam Passed"],
            ["from", "From"],
            ["to", "To"],
            ["durationOfCourse", "Course Duration"],
            ["majorSubject", "Major Subject"],
            ["percentageOfMarks", "Percentage / CGPA"],
          ].map(([key, label]) => (
            <Field
              key={key}
              label={label}
              type={key === "from" || key === "to" ? "date" : "text"}
              value={item[key]}
              onChange={(value) =>
                updateArray("educationDetails", index, key, value)
              }
            />
          ))}
        </div>

        <div className="rounded-lg border border-dashed border-ink-200 dark:border-ink-700 bg-ink-50 dark:bg-ink-800/50 p-4">
          <EducationCertificate
            document={uploadedDocuments.find(
              (doc) => doc._id === item.certificateDocumentId
            )}
            file={item.certificateFile}
            saving={saving}
            onChoose={(file) => {
              setMessage("");
              updateArray("educationDetails", index, "certificateFile", file);
            }}
            onUpload={handleEducationCertificateUpload}
          />
        </div>
      </div>
    ))}
  </div>
</Section>}


      {part === "education" && <Section title="Training and professional membership" badge="Optional">
        <RepeatableSection
          title="Training / Membership"
          items={form.trainingMemberships}
          fields={[
            { key: "institution", label: "Institution Name" },
            {
              key: "natureOfTrainingMembership",
              label: "Training / Membership Details",
            },
            { key: "durationOfTraining", label: "Duration" },
          ]}
          onAdd={() =>
            addArray("trainingMemberships", {
              institution: "",
              natureOfTrainingMembership: "",
              durationOfTraining: "",
            })
          }
          onRemove={(i) => removeArray("trainingMemberships", i)}
          onChange={(i, f, v) => updateArray("trainingMemberships", i, f, v)}
        />
      </Section>}

   
{part === "education" && <Section title="Languages known" badge="Optional">
  <p className="text-sm text-ink-500 dark:text-ink-300">
    Select the languages known by the employee and specify their skills.
  </p>

  <div className="space-y-4">
    {form.languagesKnown.map((item, index) => (
      <div
        key={index}
        className="rounded-xl border border-ink-200 dark:border-ink-700 bg-white dark:bg-ink-900 p-4"
      >
        <div className="mb-4 flex items-center justify-between">
          <h4 className="font-semibold text-ink-700 dark:text-ink-200">
            Language {index + 1}
          </h4>

          <button
            type="button"
            onClick={() => removeArray("languagesKnown", index)}
            className="text-sm font-medium text-red-600 hover:text-red-700 dark:text-red-400"
          >
            Remove
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-ink-700 dark:text-ink-200">
              Select Language
            </label>

            <select
              value={
                LANGUAGE_OPTIONS.includes(item.language)
                  ? item.language
                  : item.language
                    ? "Other"
                    : ""
              }
              onChange={(e) => {
                const value = e.target.value;
                updateArray(
                  "languagesKnown",
                  index,
                  "language",
                  value === "Other" ? "" : value
                );
              }}
              className="w-full rounded-lg border border-ink-200 dark:border-ink-700 px-3 py-2.5 outline-none focus:border-brand-500"
            >
              <option value="">Select Language</option>
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          </div>

          {(!LANGUAGE_OPTIONS.includes(item.language) ||
            item.language === "") && (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700 dark:text-ink-200">
                Enter Other Language
              </label>
              <input
                type="text"
                value={item.language || ""}
                onChange={(e) =>
                  updateArray(
                    "languagesKnown",
                    index,
                    "language",
                    e.target.value
                  )
                }
                placeholder="Enter language name"
                className="w-full rounded-lg border border-ink-200 dark:border-ink-700 px-3 py-2.5 outline-none focus:border-brand-500"
              />
            </div>
          )}

          {[
            { key: "speak", label: "Can Speak?" },
            { key: "read", label: "Can Read?" },
            { key: "write", label: "Can Write?" },
          ].map((skill) => (
            <div key={skill.key}>
              <label className="mb-1 block text-sm font-medium text-ink-700 dark:text-ink-200">
                {skill.label}
              </label>

              <select
                value={item[skill.key] || ""}
                onChange={(e) =>
                  updateArray(
                    "languagesKnown",
                    index,
                    skill.key,
                    e.target.value
                  )
                }
                className="w-full rounded-lg border border-ink-200 dark:border-ink-700 px-3 py-2.5 outline-none focus:border-brand-500"
              >
                <option value="">Select</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>

  <button
    type="button"
    onClick={() =>
      addArray("languagesKnown", {
        language: "",
        speak: "",
        read: "",
        write: "",
      })
    }
    className="btn-primary !px-4 !py-2.5"
  >
    + Add Another Language
  </button>
</Section>}


      {part === "work" && <Section title="Past work" note="Start with the latest employer" badge="Optional">
        <RepeatableSection
          title="Previous Employment"
          items={form.previousEmployments}
          fields={[
            { key: "employerName", label: "Employer Name" },
            { key: "address", label: "Employer Address" },
            { key: "from", label: "From", type: "date" },
            { key: "to", label: "To", type: "date" },
            { key: "lastSalaryDrawnCTC", label: "Last Salary / CTC" },
            { key: "natureOfWork", label: "Nature of Work" },
            { key: "reasonForLeaving", label: "Reason for Leaving" },
          ]}
          onAdd={() =>
            addArray("previousEmployments", {
              employerName: "",
              address: "",
              from: "",
              to: "",
              lastSalaryDrawnCTC: "",
              natureOfWork: "",
              reasonForLeaving: "",
            })
          }
          onRemove={(i) => removeArray("previousEmployments", i)}
          onChange={(i, f, v) => updateArray("previousEmployments", i, f, v)}
        />
      </Section>}

      {part === "family" && <Section title="Family" note="Spouse, children, parents and dependents" badge="Optional">
        <div className="space-y-4">
          <h3 className="font-medium">Spouse Details (if applicable)</h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Name"
              value={form.familyDetails.spouse.name}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "name", v)
              }
            />

            <Field
              label="Date of Birth"
              type="date"
              value={form.familyDetails.spouse.dob}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "dob", v)
              }
            />

            <Field
              label="Date of Marriage"
              type="date"
              value={form.familyDetails.spouse.dateOfMarriage}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "dateOfMarriage", v)
              }
            />

            <SelectField
              label="Gender"
              value={form.familyDetails.spouse.sex}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "sex", v)
              }
              options={GENDERS}
            />

            <Field
              label="Qualification"
              value={form.familyDetails.spouse.qualification}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "qualification", v)
              }
            />

            <Field
              label="Occupation"
              value={form.familyDetails.spouse.occupation}
              onChange={(v) =>
                updateNested("familyDetails", "spouse", "occupation", v)
              }
            />
          </div>
        </div>

        <div className="border-t border-ink-100 dark:border-ink-800 pt-5">
          <RepeatableSection
            title="Children"
            items={form.familyDetails.children}
            fields={[
              { key: "name", label: "Name" },
              { key: "dob", label: "Date of Birth", type: "date" },
              { key: "sex", label: "Gender", options: GENDERS },
              { key: "qualification", label: "Qualification" },
              { key: "occupation", label: "Occupation" },
              { key: "address", label: "Address" },
            ]}
            onAdd={() =>
              addFamilyArray("children", {
                name: "",
                dob: "",
                sex: "",
                qualification: "",
                occupation: "",
                address: "",
              })
            }
            onRemove={(i) => removeFamilyArray("children", i)}
            onChange={(i, f, v) =>
              updateFamilyArray("children", i, f, v)
            }
          />
        </div>

        <div className="border-t border-ink-100 dark:border-ink-800 pt-5">
          <RepeatableSection
            title="Parents / Dependents"
            items={form.familyDetails.parentsAndDependents}
            fields={[
              { key: "name", label: "Name" },
              { key: "dob", label: "Date of Birth", type: "date" },
              { key: "sex", label: "Gender", options: GENDERS },
              {
                key: "relationship",
                label: "Relationship",
                options: RELATIONSHIPS,
              },
              { key: "qualification", label: "Qualification" },
              { key: "occupation", label: "Occupation" },
              { key: "address", label: "Address" },
            ]}
            onAdd={() =>
              addFamilyArray("parentsAndDependents", {
                name: "",
                dob: "",
                sex: "",
                relationship: "",
                qualification: "",
                occupation: "",
                address: "",
              })
            }
            onRemove={(i) => removeFamilyArray("parentsAndDependents", i)}
            onChange={(i, f, v) =>
              updateFamilyArray("parentsAndDependents", i, f, v)
            }
          />
        </div>
      </Section>}

     
{part === "ids" && <Section title="ID numbers and declaration" note="The declaration at the end is needed" badge="Required">
  {ID_TYPES.map((documentType) => {
    const saved =
      form.otherDetails.identityDocuments.find(
        (doc) => doc.documentType === documentType
      ) || {};

    return (
      <fieldset
        key={documentType}
        className="rounded-xl border border-ink-200 p-4 dark:border-ink-700"
      >
        <legend className="px-2 text-sm font-semibold text-ink-800 dark:text-ink-100">
          {documentType}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ID_FIELDS.map((field) => (
            <Field
              key={field.key}
              label={field.label}
              type={field.type}
              value={saved[field.key]}
              onChange={(value) => updateIdentity(documentType, field.key, value)}
            />
          ))}
        </div>
      </fieldset>
    );
  })}

  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
    <TextArea
      label="Hobbies & Interests"
      value={form.otherDetails.hobbiesInterests || ""}
      onChange={(v) =>
        updateSection("otherDetails", "hobbiesInterests", v)
      }
    />

    <TextArea
      label="Awards & Achievements"
      value={form.otherDetails.awardsAchievements || ""}
      onChange={(v) =>
        updateSection("otherDetails", "awardsAchievements", v)
      }
    />

    <Field
      label="Personal Mail Address"
      type="email"
      value={form.otherDetails.personalEmailAddress || ""}
      onChange={(v) =>
        updateSection("otherDetails", "personalEmailAddress", v)
      }
    />
  </div>

  <OtherDetailsDeclaration
    dob={form.personalDetails.dob}
    details={form.otherDetails}
    showError={declarationMissing && !form.otherDetails.declarationAccepted}
    onChange={(field, value) => updateSection("otherDetails", field, value)}
  />
</Section>}


    
{part === "documents" && <Section title="Documents" note="PDF, JPG or PNG" badge="Required">
  <p className="text-sm text-ink-600 dark:text-ink-300">
    Files are uploaded when you save the draft or submit. The photo and the
    signature have their own parts.
  </p>

  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
    {DOCUMENT_NAMES.filter((name) => !CAPTURED_DOCUMENTS.includes(name)).map((documentName) => {
      const uploaded = uploadedDocuments.findLast(
        (doc) =>
          doc.documentName === documentName &&
          ["UPLOADED", "VERIFIED"].includes(doc.status)
      );
      const isVerified = uploaded?.status === "VERIFIED";

      const isRequired =
        REQUIRED_DOCUMENT_NAMES.includes(documentName);

      const selectedFile = selectedFiles[documentName];

      return (
        <div
          key={documentName}
          className="space-y-3 rounded-xl border border-ink-200 dark:border-ink-700 p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                {documentName}
              </h3>

              {isRequired && (
                <span className="mt-1 inline-block text-xs font-medium text-red-600 dark:text-red-400">
                  Required
                </span>
              )}
            </div>

            {uploaded && (
              <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                {isVerified ? "Verified" : "Uploaded"}
              </span>
            )}
          </div>

          {uploaded && (
            <div className="flex items-center justify-between gap-3 text-xs text-ink-600 dark:text-ink-300">
              <p className="break-all">
                {uploaded.fileName || "Document received"}
              </p>
              {!isVerified && (
                <button
                  type="button"
                  disabled={saving}
                  aria-label={`Remove uploaded ${documentName}`}
                  onClick={() => removeDocument(uploaded)}
                  className="shrink-0 rounded-lg border border-red-200 px-3 py-1.5 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400"
                >
                  Remove
                </button>
              )}
            </div>
          )}

          {!isVerified && (
            <>
              <label
                htmlFor={`file-${documentName}`}
                className="block text-sm font-medium text-ink-700 dark:text-ink-200"
              >
                {uploaded ? "Replace with another file" : "Choose document"}
              </label>

              <input
                id={`file-${documentName}`}
                key={`${documentName}-${selectedFile?.name || "empty"}`}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="w-full text-sm"
                onChange={(event) => {
                  const file = event.target.files?.[0] || null;

                  if (!file) return;

                  const allowedTypes = [
                    "application/pdf",
                    "image/jpeg",
                    "image/png",
                  ];

                  if (!allowedTypes.includes(file.type)) {
                    setMessage(
                      "Please choose a PDF, JPG, JPEG or PNG file."
                    );
                    event.target.value = "";
                    return;
                  }

                  setMessage("");

                  setSelectedFiles((previous) => ({
                    ...previous,
                    [documentName]: file,
                  }));
                }}
              />

              {selectedFile && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-100 bg-brand-50 p-3 dark:border-ink-700 dark:bg-ink-800">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-brand-800 dark:text-ink-100">
                      Attached file
                    </p>
                    <p className="break-all text-xs text-ink-700 dark:text-ink-200">
                      {selectedFile.name}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFiles((previous) => ({
                        ...previous,
                        [documentName]: null,
                      }));
                    }}
                    className="shrink-0 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                  >
                    Remove
                  </button>
                </div>
              )}

              {!selectedFile && !uploaded && (
                <p className="text-xs text-ink-400">
                  No file attached yet.
                </p>
              )}
            </>
          )}
        </div>
      );
    })}
  </div>
</Section>}


{part === "photo" && <Section title="Photo" note="Take it with the camera or choose a file" badge="Required">
  <EmployeePhoto
    employeeId={employeeId}
    document={uploadedDocuments.findLast(
      (doc) => doc.documentName === PHOTOGRAPH
    )}
    file={selectedFiles[PHOTOGRAPH]}
    disabled={saving}
    onChange={(file) =>
      setSelectedFiles((previous) => ({ ...previous, [PHOTOGRAPH]: file }))
    }
  />
</Section>}

{part === "signature" && <Section title="Signature" note="The employee signs here" badge="Required">
  <EmployeeSignature
    document={uploadedDocuments.findLast(
      (doc) => doc.documentName === SIGNATURE
    )}
    file={selectedFiles[SIGNATURE]}
    imageUrl={employeeSignaturePreviewUrl}
    disabled={saving}
    onChange={(file) =>
      setSelectedFiles((previous) => ({ ...previous, [SIGNATURE]: file }))
    }
  />
</Section>}

  {part === "policies" && <div className="space-y-4">
<Section title="Policies" note="Open each one, read it with the employee and tick it">
  <div id="joining-kit-print" className="space-y-3">

    {/* Acceptance of Terms & Conditions */}
    <div className="overflow-hidden rounded-xl border border-ink-200 dark:border-ink-700">

      <button
        type="button"
        onClick={() =>
          setOpenJoiningSection(
            openJoiningSection === "terms" ? null : "terms"
          )
        }
        className="flex w-full items-center justify-between bg-ink-50 dark:bg-ink-800/50 p-4 text-left hover:bg-brand-50 dark:hover:bg-ink-800"
      >
        <span className="font-semibold text-ink-800 dark:text-ink-100">
          Acceptance of Terms & Conditions
        </span>

        <span className="text-xl">
          {openJoiningSection === "terms" ? "−" : "+"}
        </span>
      </button>

      {(openJoiningSection === "terms" || isPrintMode) && (
        <div className="space-y-4 border-t border-ink-200 dark:border-ink-700 p-4">

          <div className="rounded-lg bg-ink-50 dark:bg-ink-800/50 p-4">
            <h3 className="mb-2 font-semibold text-ink-800 dark:text-ink-100">
              Terms & Conditions
            </h3>

            
<div className="space-y-5 text-sm leading-7 text-ink-700 dark:text-ink-200">

  <div>
    <p>TO,</p>
    <p>Human Resource Department</p>
    <p>
      4Th Floor Kalinga Vihar Patrapada, Bhubaneswar,
      Khordha 751019, Odisha
    </p>
    <p className="mt-3 font-semibold">
      Subject: Acceptance of Terms & Conditions
    </p>
    <p>Dear Madam/Sir,</p>
   <p>
    I have joined at{" "}
    <strong>{company || "..........................."}</strong>
    {" "}on dated{" "}
    <strong>
      {form.personalDetails.dateOfJoining || "..........................."}
    </strong>
    {" "}as the Designation{" "}
    <strong>
      {form.employmentDetails.designation || "..........................."}
    </strong>.
    I am posted at the client site{" "}
    <strong>
      {site || "..........................."}
    </strong>
    {" "}Located at{" "}
    <strong>
      {form.employmentDetails.siteLocation || "..........................."}
    </strong>.
  </p>

  <p>
    The offer letter dated{" "}
    <strong>
      {form.employmentDetails.offerLetterDate || "..........................."}
    </strong>
    {" "}has the total composition structure and I agree to join
    with this said composition structure.
  </p>
</div>

  <h3 className="font-bold text-base">
    TERMS & CONDITIONS FOR JOINING
  </h3>

  <div>
    <p className="font-semibold">1. Eligibility Criteria</p>
    <ul className="list-disc pl-6">
      <li>Candidate must be between 22 to 55 years of age.</li>
      <li>Male candidates with relevant industrial experience will be preferred.</li>
      <li>Candidate must not be involved in any criminal, disciplinary, theft, or police cases.</li>
      <li>Candidate must be physically fit and free from chronic diseases such as BP, colour vision issues, hearing problems, or nerve-related disorders.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">2. Conduct & Discipline</p>
    <ul className="list-disc pl-6">
      <li>Candidates must be well-groomed, properly dressed, and well-behaved.</li>
      <li>Alcohol and drug use is strictly prohibited within company premises and accommodation areas of work.</li>
      <li>Employees must respect and obey reporting authorities at all times.</li>
      <li>Any involvement in strikes, union activities, unethical practices, or sabotage will lead to:
        <ul className="list-[circle] pl-6">
          <li>Immediate termination without salary</li>
          <li>Possible legal action</li>
          <li>Blacklisting from future employment at client sites</li>
        </ul>
      </li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">3. Employment Restrictions</p>
    <ul className="list-disc pl-6">
      <li>Employees are strictly prohibited from joining any direct or indirect employment opportunities at client sites during their service and for 3 years after leaving the company.</li>
    </ul>
  </div>

  
<div className="border-t border-ink-200 dark:border-ink-700 pt-3 text-right">
  {employeeSignaturePreviewUrl ? (
    <img
      src={employeeSignaturePreviewUrl}
      alt="Employee Signature"
      className="inline-block h-14 max-w-48 object-contain"
    />
  ) : (
    <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
      The employee signs in the Signature part.
    </p>
  )}

  <p className="font-semibold">Signature of Employee</p>
</div>


  <div>
    <p className="font-semibold">4. Documentation Requirements</p>
    <p>At the time of joining, candidates must provide:</p>
    <ul className="list-disc pl-6">
      <li>Original Adhara Card</li>
      <li>Educational certificates in original for verification</li>
      <li>Bank account details</li>
      <li>4 passport-size photographs</li>
      <li>Police Verification Certificate (mandatory)</li>
      <li>Self-declaration (handwritten) confirming no involvement in bribery or criminal cases</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">5. Accommodation & Facilities</p>
    <ul className="list-disc pl-6">
      <li>Accommodation will be provided by the company; location and cost will be deducted by management.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">6. Uniform & PPE Policy</p>
    <ul className="list-disc pl-6">
      <li>Employees will receive:
        <ul className="list-[circle] pl-6">
          <li>2 sets of PPE and 2 pairs of shoes per year</li>
        </ul>
      </li>
      <li>At joining:
        <ul className="list-[circle] pl-6">
          <li>1 uniform + 1 pair of shoes</li>
          <li>Second uniform after 1 month</li>
        </ul>
      </li>
      <li>Replacement of shoes will be provided if damaged.</li>
      <li>Extra uniforms/shoes cost will be charged to the employee.</li>
      <li>If an employee leaves within 1 year, Rs.6000 will be deducted towards PPE and uniform cost.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">7. Medical & Safety</p>
    <ul className="list-disc pl-6">
      <li>Annual medical check-up is mandatory (cost borne by employee).</li>
      <li>Employees must follow:
        <ul className="list-[circle] pl-6">
          <li>Clients working guidelines</li>
          <li>Occupational Health & Safety procedures</li>
        </ul>
      </li>
      <li>Training on fire safety, hazards, and PPE usage is mandatory.</li>
    </ul>
  </div>

  
<div className="border-t border-ink-200 dark:border-ink-700 pt-3 text-right">
  {employeeSignaturePreviewUrl ? (
    <img
      src={employeeSignaturePreviewUrl}
      alt="Employee Signature"
      className="inline-block h-14 max-w-48 object-contain"
    />
  ) : (
    <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
      The employee signs in the Signature part.
    </p>
  )}

  <p className="font-semibold">Signature of Employee</p>
</div>


  <div>
    <p className="font-semibold">8. Salary & Payment Terms</p>
    <ul className="list-disc pl-6">
      <li>Salary will be paid within 10 days of the month (may vary in exigencies).</li>
      <li>New employees must complete a full calendar month or be on duty for the balance number of days post his joining of the said month to receive salary; otherwise, salary will be put on hold.</li>
      <li>If on approved leave during salary processing:
        <ul className="list-[circle] pl-6">
          <li>70% salary will be paid</li>
          <li>Remaining paid after resuming within 3 days</li>
        </ul>
      </li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">9. Notice Period & Exit Policy</p>
    <ul className="list-disc pl-6">
      <li>15 days’ notice period should be given by the employee who is on probation for a period of 6 months, or else money for the notice period would be deducted from salary.</li>
      <li>One month’ notice period will be applicable after six months of services.</li>
      <li>Employees resigning need to give one month notice or else the employee has to pay back the notice money, failing which:
        <ul className="list-[circle] pl-6">
          <li>Legal action may be taken</li>
          <li>Employee may be blacklisted</li>
        </ul>
      </li>
      <li>Proper exit procedure must be followed before exit to get the release letter.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">10. Leave, Benefits & Deductions</p>
    <ul className="list-disc pl-6">
      <li>Salary includes: Group insurance, Accommodation, Conveyance, Leave, Bonus, PF.</li>
      <li>Insurance and medical costs will be deducted once activated.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">11. Workplace Rules</p>
    <ul className="list-disc pl-6">
      <li>Employees must not engage in:
        <ul className="list-[circle] pl-6">
          <li>Bribery</li>
          <li>Unauthorized monetary transactions</li>
          <li>Personal work during duty hours</li>
        </ul>
      </li>
      <li>Gate pass and movement must be recorded through Head Office & Movement Register.</li>
    </ul>
  </div>

  <div>
    <p className="font-semibold">12. Rejoining Policy</p>
    <ul className="list-disc pl-6">
      <li>No payment will be made unless the employee rejoins after absconding or any other cause.</li>
      <li>Rejoining and payment approval will depend on management decision.</li>
    </ul>
  </div>

 
<div className="border-t border-ink-200 dark:border-ink-700 pt-3 text-right">
  {employeeSignaturePreviewUrl ? (
    <img
      src={employeeSignaturePreviewUrl}
      alt="Employee Signature"
      className="inline-block h-14 max-w-48 object-contain"
    />
  ) : (
    <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
      The employee signs in the Signature part.
    </p>
  )}

  <p className="font-semibold">Signature of Employee</p>
</div>


</div>


          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.policyAcceptance.termsAndConditions}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  policyAcceptance: {
                    ...prev.policyAcceptance,
                    termsAndConditions: e.target.checked,
                  },
                }))
              }
              className="mt-1"
            />

            <span>
              I have read and accept the Terms & Conditions.
            </span>
          </label>

        </div>
      )}
    </div>

{/* Acceptance of Leave & Duty Policies */}
<div className="overflow-hidden rounded-xl border border-ink-200 dark:border-ink-700">

  {/* Accordion Header */}
  <button
    type="button"
    onClick={() =>
      setOpenJoiningSection(
        openJoiningSection === "leave" ? null : "leave"
      )
    }
    className="flex w-full items-center justify-between bg-ink-50 dark:bg-ink-800/50 p-4 text-left hover:bg-brand-50 dark:hover:bg-ink-800"
  >
    <span className="font-semibold text-ink-800 dark:text-ink-100">
      Acceptance of Leave & Duty Policies
    </span>

    <span className="text-xl">
      {openJoiningSection === "leave" ? "−" : "+"}
    </span>
  </button>

  {/* Accordion Content */}
 {(openJoiningSection === "leave" || isPrintMode) && (
    <div className="space-y-5 border-t border-ink-200 dark:border-ink-700 p-5">

      {/* Leave Policy */}
      <div>
        <h3 className="mb-3 text-base font-bold text-ink-800 dark:text-ink-100">
          LEAVE POLICY
        </h3>

        <ul className="list-disc space-y-2 pl-6 text-sm leading-7 text-ink-700 dark:text-ink-200">
          <li>
            Employees will be eligible for leave on completion of a full calendar year of service as under:
            <ul className="list-[circle] pl-6">
              <li>One day of leave for completion of 20 days of work done by them.</li>
              <li>This will not be applicable for those for whom leave wages have been included in the CTC.</li>
              <li>Leave can be granted on completion of one year of service or on pro-rata in case of exigencies.</li>
            </ul>
          </li>

          <li>
            In case of an emergency or hospitalization, leave may be approved by the Head Office (HO).
          </li>

          <li>
            Employees must submit their leave application at least 7 days in advance.
          </li>

          <li>
            All leave applications are subject to approval by the Head Office (HO).
          </li>

          <li>
            A follow-up call should be made 5 days before completion of the approved leave period.
          </li>

          <li>
            A fine of Rs.200 per day will be imposed for leave-related non-compliance as applicable under the approved leave policy.
          </li>
        </ul>
      </div>

      {/* Duty & Overtime Policy */}
      <div className="border-t border-ink-200 dark:border-ink-700 pt-5">
        <h3 className="mb-3 text-base font-bold text-ink-800 dark:text-ink-100">
          DUTY & OVERTIME (OT) POLICY
        </h3>

        <ul className="list-disc space-y-2 pl-6 text-sm leading-7 text-ink-700 dark:text-ink-200">
          <li>
            Each employee is allowed to perform a maximum of 6 days of overtime (OT).
          </li>

          <li>
            For up to 6 days of overtime: No food or additional allowances will be provided by the company.
          </li>

          <li>
            If overtime exceeds 6 days: The company will provide food facilities to the employee.
          </li>

          <li>
            Overtime will be distributed and calculated fairly and equally among employees, as per company policy.
          </li>
        </ul>
      </div>

      {/* Single Combined Acceptance */}
      <div className="border-t border-ink-200 dark:border-ink-700 pt-5">
        <label className="flex items-start gap-3 text-sm text-ink-700 dark:text-ink-200">
          <input
            type="checkbox"
            checked={
              form.policyAcceptance.leavePolicy &&
              form.policyAcceptance.dutyAndOvertimePolicy
            }
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                policyAcceptance: {
                  ...prev.policyAcceptance,
                  leavePolicy: e.target.checked,
                  dutyAndOvertimePolicy: e.target.checked,
                },
              }))
            }
            className="mt-1 h-4 w-4"
          />

          <span>
            I have carefully read and understood the Leave Policy and Duty & Overtime Policy and agree to abide by them.
          </span>
        </label>
      </div>

      {/* Single Signature Position */}
      <div className="border-t border-ink-200 dark:border-ink-700 pt-6">
        <div className="ml-auto w-64 text-center">
          <div className="flex h-20 items-end justify-center border-b border-ink-300 dark:border-ink-600">
            {employeeSignaturePreviewUrl ? (
              <img
                src={employeeSignaturePreviewUrl}
                alt="Employee Signature"
                className="inline-block h-14 max-w-48 object-contain"
              />
            ) : (
              <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
                The employee signs in the Signature part.
              </p>
            )}
          </div>
 
          <p className="mt-2 text-sm font-semibold text-ink-800 dark:text-ink-100">
            Signature of Employee
          </p>
        </div>
      </div>

    </div>
  )}
</div>

{/* Penalties & Punishment Policy Accordion */}
<div className="border rounded-lg overflow-hidden">
  <button
    type="button"
    onClick={() =>
      setOpenJoiningSection(
        openJoiningSection === "penalties" ? null : "penalties"
      )
    }
    className="w-full flex justify-between items-center p-4 bg-brand-50 dark:bg-ink-800 font-semibold text-left"
  >
    <span>Acceptance of Penalties & Punishment Policy</span>
    <span>{openJoiningSection === "penalties" ? "−" : "+"}</span>
  </button>

  {(openJoiningSection === "penalties" || isPrintMode) && (
    <div className="p-5 space-y-4">
      <h3 className="text-center font-bold text-lg">
        PENALTIES & PUNISHMENT POLICY – UTKAL GROUP
      </h3>

      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse border border-ink-300 dark:border-ink-600 text-sm">
          <thead>
            <tr className="bg-brand-50 dark:bg-ink-800">
              <th className="border border-ink-300 dark:border-ink-600 p-2">Sl. No.</th>
              <th className="border border-ink-300 dark:border-ink-600 p-2">
                Offence / Violation
              </th>
              <th className="border border-ink-300 dark:border-ink-600 p-2">
                Penalty / Disciplinary Action
              </th>
            </tr>
          </thead>

          <tbody>
            {[
              [
                "1",
                "Failure to display Photo ID and/or failure to wear the prescribed uniform",
                "Warning 1st and 2nd. Rs 500/- per instance thereafter.",
              ],
              [
                "2",
                "Being under the influence of alcohol, tobacco or any other prohibited substance; sleeping during duty hours; or any other serious misconduct during duty hours / unauthorized stay in a guest house after taking Alcohol",
                "Rs 1000/- per incident with removal of the offender and termination of employment.",
              ],
              [
                "3",
                "Unsatisfactory performance",
                "500/- per instance thereafter and termination",
              ],
              [
                "4",
                "Absenteeism without approved leave or authorization",
                "Rs 200/- per day, it will continue day by day",
              ],
              [
                "5",
                "Any other breach, violation or contravention of company rules, terms or conditions of employment",
                "Rs 500/- will be imposed per day",
              ],
              [
                "6",
                "Failure to use or possess prescribed Personal Protective Equipment (PPE)",
                "Rs 200/- per instance",
              ],
              [
                "7",
                "Misbehaviour, theft, fraud, violence or other serious misconduct",
                "Rs 5000/- with removal of the offender and termination of employment.",
              ],
              [
                "8",
                "Minimum monthly attendance requirement of 24 days, where applicable. Leave application not submitted through the prescribed channel",
                "Count as absenteeism and impose penalty accordingly.",
              ],
              [
                "9",
                "Approved leave application not submitted to the concerned authority within the prescribed time",
                "Payment will be hold.",
              ],
              [
                "10",
                "Absconding from assigned duty/site without authorization",
                "Rs 1000/- penalty along with Pending dues.",
              ],
              [
                "11",
                "Failure to serve the applicable 15-day notice period and/or failure to complete the required clearance process",
                "F&F settlement amount hold.",
              ],
              [
                "12",
                "On resignation/termination, employee fails to complete clearance within 15 days",
                "Payment will not be paid.",
              ],
              [
                "13",
                "Employment/service of less than 21 days",
                "Payment will not be paid",
              ],
              [
                "14",
                "Leave application not submitted through the prescribed channel",
                "Payment will be hold.",
              ],
              [
                "15",
                "Mobile phone found/used at the site in violation of site rules",
                "1st instance: Rs.1,000; 2nd instance: Rs.2,000. The employee shall also be informed/issued a warning on the same day.",
              ],
              [
                "16",
                "Employee raises a complaint with a client in violation of the prescribed communication/escalation process",
                "2000 Per Incident",
              ],
            ].map((item) => (
              <tr key={item[0]}>
                <td className="border border-ink-300 dark:border-ink-600 p-2 text-center">
                  {item[0]}
                </td>
                <td className="border border-ink-300 dark:border-ink-600 p-2">
                  {item[1]}
                </td>
                <td className="border border-ink-300 dark:border-ink-600 p-2">
                  {item[2]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-sm leading-6">
        <strong>
          The Company reserves the right to terminate his/ her employment
          without any notice. If an employee commits any breach of the
          Code of Conduct and Disciplinary Procedures or his conduct is
          detrimental to the interests of the Company his/her services
          will be terminated without any notice or payment in lieu thereof.
        </strong>
      </p>

      <h4 className="font-semibold">Acceptance:</h4>

      <p className="text-sm leading-8">
  I{" "}
  <span className="font-semibold">
    {form.personalDetails.name || "........................................"}
  </span>{" "}
  S/O/D/O{" "}
  <input
    type="text"
    value={form.personalDetails.fatherMotherSpouseName || ""}
    onChange={(e) =>
      updateSection("personalDetails", "fatherMotherSpouseName", e.target.value)
    }
    placeholder="Enter Name"
    className="inline-block w-56 border-b border-ink-300 dark:border-ink-600 bg-transparent px-2 py-1 outline-none focus:border-brand-600"
  />{" "}
  have carefully read and understood the terms and conditions stated
  in the appointment letter and hereby confirm my acceptance for the
  same as designation of{" "}
  <span className="font-semibold">
    {form.employmentDetails.designation ||
      "........................................"}
  </span>
  . I undertake to abide by the same.
</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
        <div>
          <p>Date: {form.personalDetails.dateOfJoining || "........................"}</p>
          <p className="mt-4">Place: {form.employmentDetails.siteLocation || "........................"}</p>
        </div>
        <div>
          <p>Employee Name: {form.personalDetails.name || "........................"}</p>
       <p className="mt-2">
  Employee ID:{" "}
  <input
    type="text"
    value={form.policyAcceptance.penaltiesEmployeeId || ""}
    onChange={(e) =>
      updateSection("policyAcceptance", "penaltiesEmployeeId", e.target.value)
    }
    placeholder="Enter Employee ID"
    className="inline-block w-40 border-b border-ink-300 dark:border-ink-600 bg-transparent px-2 py-1 outline-none focus:border-brand-600"
  />
</p>
          <p className="mt-6 font-semibold">Signature of Employee</p>
          {employeeSignaturePreviewUrl ? (
  <img
    src={employeeSignaturePreviewUrl}
    alt="Employee Signature"
    className="inline-block h-14 max-w-48 object-contain"
  />
) : (
  <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
    The employee signs in the Signature part.
  </p>
)}
        </div>
      </div>

      <label className="flex items-start gap-3 border-t pt-4">
        <input
          type="checkbox"
          checked={form.policyAcceptance.penaltiesAndPunishmentPolicy}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              policyAcceptance: {
                ...prev.policyAcceptance,
                penaltiesAndPunishmentPolicy: e.target.checked,
              },
            }))
          }
          className="mt-1"
        />
        <span className="text-sm">
          I have carefully read and understood the Penalties & Punishment
          Policy of Utkal Group and hereby confirm my acceptance. I undertake
          to abide by the same.
        </span>
      </label>
    </div>
  )}
</div>

{/* Employee Assets Declaration Accordion */}
<div className="border rounded-lg overflow-hidden">
  <button
    type="button"
    onClick={() =>
      setOpenJoiningSection(
        openJoiningSection === "assets" ? null : "assets"
      )
    }
    className="w-full flex justify-between items-center p-4 bg-brand-50 dark:bg-ink-800 font-semibold text-left"
  >
    <span>Employee Declaration – Office Assets</span>
    <span>{openJoiningSection === "assets" ? "−" : "+"}</span>
  </button>

  {(openJoiningSection === "assets" || isPrintMode) && (
    <div className="p-5 space-y-4">
      <h3 className="text-center font-bold text-lg">
        EMPLOYEE DECLARATION FOR OFFICE ASSETS
      </h3>

      <div className="space-y-2 text-sm leading-6">
        <p>TO,</p>
        <p>Human Resource Department</p>
        <p>
          4Th Floor KalingaVihar Patrapada, Bhubaneswar,
          Khordha, 751019, Odisha
        </p>

        <p className="font-semibold">
          Subject: Employee Declaration for return of office assets
          issued to him/her for clearance purpose before leaving the job
        </p>

        <p>Dear Madam/Sir,</p>

        <p>
          I have joined at{" "}
          <strong>{company || "............................"}</strong>,
          on dated{" "}
          <strong>
            {form.personalDetails.dateOfJoining || "............................"}
          </strong>{" "}
          as the Designation{" "}
          <strong>
            {form.employmentDetails.designation || "............................"}
          </strong>.
          I am posted at the client site{" "}
          <strong>{site || "............................"}</strong>{" "}
          Located at{" "}
          <strong>
            {form.employmentDetails.siteLocation || "............................"}
          </strong>.
          I have received the following office assets at joining time
          at <strong>{companyName(company) || "............................"}</strong> listed below:
        </p>
      </div>

      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse border border-ink-300 dark:border-ink-600 text-sm">
          <thead>
            <tr className="bg-brand-50 dark:bg-ink-800">
              {["SL", "Product", "Size", "Pair", "Status", "Confirmation"].map(
                (heading) => (
                  <th key={heading} className="border border-ink-300 dark:border-ink-600 p-2">
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>

          <tbody>
            {ASSET_PRODUCTS.map((product, index) => (
              <tr key={index}>
                <td className="border border-ink-300 dark:border-ink-600 p-2 text-center">
                  {index + 1}
                </td>

                <td className="border border-ink-300 dark:border-ink-600 p-2">
                  <input
                    className="w-full min-w-[100px] border rounded p-1"
                    value={form.assetsIssued?.[index]?.product ?? product}
                    onChange={(e) =>
                      setForm((prev) => {
                        const assets = [...(prev.assetsIssued || [])];
                        assets[index] = {
                          ...(assets[index] || {}),
                          product: e.target.value,
                        };
                        return { ...prev, assetsIssued: assets };
                      })
                    }
                  />
                </td>

                {["size", "pair", "status", "confirmation"].map((field) => (
                  <td key={field} className="border border-ink-300 dark:border-ink-600 p-2">
                    <input
                      className="w-full min-w-[70px] border rounded p-1"
                      value={form.assetsIssued?.[index]?.[field] || ""}
                      onChange={(e) =>
                        setForm((prev) => {
                          const assets = [...(prev.assetsIssued || [])];
                          assets[index] = {
                            ...(assets[index] || {}),
                            product:
                              assets[index]?.product ?? product,
                            [field]: e.target.value,
                          };
                          return { ...prev, assetsIssued: assets };
                        })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 text-sm leading-6">
        <p>
          I have received the material / assets from HR Department
          mentioned above on dated
          {" "}
          <strong>
            {form.assetDeclaration.receivedDate || "............................"}
          </strong>.
          I am giving the declaration that I will obey the Dress Code
          Policy, Attendance Policy, and Leave Policy as per the Principal
          Employer. I again declare that before leaving the job I will give
          writing to my reporting authority as well as serve the Notice
          period of 1 Month and return all the Office Assets issued to me
          in perfect condition for clearance purpose.
        </p>

        <p>Thanks and Regards</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
        <div>
          <label className="block font-medium mb-1">Place</label>
          <input
            className="w-full border rounded p-2"
            value={form.employmentDetails.siteLocation || ""}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                employmentDetails: {
                  ...prev.employmentDetails,
                  siteLocation: e.target.value,
                },
              }))
            }
          />

          <label className="block font-medium mt-3 mb-1">Date</label>
          <input
            type="date"
            className="w-full border rounded p-2"
            value={form.assetDeclaration.receivedDate || ""}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                assetDeclaration: {
                  ...prev.assetDeclaration,
                  receivedDate: e.target.value,
                },
              }))
            }
          />
        </div>

        <div>
          <p className="font-semibold mb-2">Employee Signature</p>
         {employeeSignaturePreviewUrl ? (
  <img
    src={employeeSignaturePreviewUrl}
    alt="Employee Signature"
    className="inline-block h-14 max-w-48 object-contain"
  />
) : (
  <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
    The employee signs in the Signature part.
  </p>
)}

          <label className="block font-medium mb-1">Employee Name</label>
          <input
            className="w-full border rounded p-2"
            value={form.personalDetails.name || ""}
            readOnly
          />

          <label className="block font-medium mt-3 mb-1">Employee Code</label>
         <input
  type="text"
  className="w-full border rounded p-2"
  value={form.assetDeclaration.employeeCode || ""}
  onChange={(e) =>
    updateSection("assetDeclaration", "employeeCode", e.target.value)
  }
  placeholder="Enter Employee Code"
/>

          <label className="block font-medium mt-3 mb-1">Client Site</label>
          <input
            className="w-full border rounded p-2"
            value={site || ""}
            readOnly
          />
        </div>
      </div>
    </div>
  )}
</div>

{/* Employee Declaration Accordion */}
<div className="border rounded-lg overflow-hidden">
  <button
    type="button"
    onClick={() =>
      setOpenJoiningSection(
        openJoiningSection === "declaration" ? null : "declaration"
      )
    }
    className="w-full flex justify-between items-center p-4 bg-brand-50 dark:bg-ink-800 font-semibold text-left"
  >
    <span>Employee Declaration</span>
    <span>{openJoiningSection === "declaration" ? "−" : "+"}</span>
  </button>

  {(openJoiningSection === "declaration" || isPrintMode) && (
    <div className="p-5 space-y-5 text-sm">
      <div>
        <label className="font-semibold">NAME:</label>
        <input
          type="text"
          value={form.personalDetails.name || ""}
          readOnly
          className="w-full border-b border-ink-300 dark:border-ink-600 p-2 mt-1 bg-ink-50 dark:bg-ink-800"
        />
      </div>

      <h3 className="text-center font-bold text-lg tracking-wide">
        DECLARATION
      </h3>

      <p className="leading-7">
        I{" "}
        <strong>
          {form.personalDetails.name || "................................"}
        </strong>
        , Son/Daughter of Shri{" "}
        <input
          type="text"
          value={form.employeeDeclaration.parentName || ""}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              employeeDeclaration: {
                ...prev.employeeDeclaration,
                parentName: e.target.value,
              },
            }))
          }
          placeholder="Father's Name"
          className="inline-block border-b border-ink-300 dark:border-ink-600 px-2 py-1 w-48 bg-transparent"
        />
        {" "}age{" "}
        <input
          type="number"
          value={form.employeeDeclaration.age || ""}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              employeeDeclaration: {
                ...prev.employeeDeclaration,
                age: e.target.value,
              },
            }))
          }
          className="inline-block border-b border-ink-300 dark:border-ink-600 px-2 py-1 w-20 bg-transparent"
        />
        {" "}years, resident of{" "}
        <input
          type="text"
          value={form.employeeDeclaration.residentialAddress || ""}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              employeeDeclaration: {
                ...prev.employeeDeclaration,
                residentialAddress: e.target.value,
              },
            }))
          }
          placeholder="Residential Address"
          className="inline-block border-b border-ink-300 dark:border-ink-600 px-2 py-1 w-64 bg-transparent"
        />
        , in the, do hereby declare that:
      </p>

      <div className="space-y-4">
        <label className="flex items-center gap-3 border rounded p-3">
          <input
            type="checkbox"
            checked={form.employeeDeclaration.noBribe}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                employeeDeclaration: {
                  ...prev.employeeDeclaration,
                  noBribe: e.target.checked,
                },
              }))
            }
          />
          <span className="font-medium">No Bribe</span>
        </label>

        <label className="flex items-center gap-3 border rounded p-3">
          <input
            type="checkbox"
            checked={form.employeeDeclaration.noCriminalCase}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                employeeDeclaration: {
                  ...prev.employeeDeclaration,
                  noCriminalCase: e.target.checked,
                },
              }))
            }
          />
          <span className="font-medium">No Criminal Case</span>
        </label>

        <label className="flex items-center gap-3 border rounded p-3">
          <input
            type="checkbox"
            checked={form.employeeDeclaration.noAlcoholOrDrugs}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                employeeDeclaration: {
                  ...prev.employeeDeclaration,
                  noAlcoholOrDrugs: e.target.checked,
                },
              }))
            }
          />
          <span className="font-medium">No alcohol or Drugs</span>
        </label>
      </div>

      <p className="leading-7">
        If the information given by me is proved false / not true at any
        point of time, I will have to face punishment as per any provision
        of Law for the time being in force as well as the benefit availed
        of by me or the benefit accrued to me shall be summarily cancelled.
      </p>

      <p className="font-semibold">The Punishments are:-</p>

      <ul className="list-disc pl-6 space-y-2">
        <li>Salary hold</li>
        <li>Legal action</li>
        <li>Penalty</li>
      </ul>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
        <div>
          <label className="block font-medium mb-1">Date (MM/DD/YYYY)</label>
          <input
            type="date"
            value={form.employeeDeclaration.declarationDate || ""}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                employeeDeclaration: {
                  ...prev.employeeDeclaration,
                  declarationDate: e.target.value,
                },
              }))
            }
            className="w-full border rounded p-2"
          />
        </div>

        <div>
          
          <p className="font-semibold mb-2">Signature:</p>
        
         {employeeSignaturePreviewUrl ? (
  <img
    src={employeeSignaturePreviewUrl}
    alt="Employee Signature"
    className="inline-block h-14 max-w-48 object-contain"
  />
) : (
  <p className="text-xs text-ink-500 dark:text-ink-300 print:h-10 print:opacity-0">
    The employee signs in the Signature part.
  </p>
)}
        </div>
      </div>
    </div>
  )}
</div>

  </div>
</Section>
<button
  type="button"
  onClick={() => {
    setIsPrintMode(true);

    setTimeout(() => {
      window.print();
    }, 500);
  }}
  className="btn-outline"
>
  Print Joining Kit & Policy Acceptance
</button>
</div>}

          {message && (
            <p role="status" className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:border-ink-700 dark:bg-ink-800 dark:text-ink-100">
              {message}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {previousPart && (
              <button type="button" className="btn-outline" onClick={() => goTo(previousPart[0])}>
                <Icon name="left" size={16} /> {previousPart[1]}
              </button>
            )}
            <button type="button" className="btn-soft ml-auto" disabled={saving} onClick={handleSaveDraft}>
              {saving ? "Saving..." : editEmployeeId ? "Save changes" : "Save as draft"}
            </button>
            {nextPart ? (
              <button type="button" className="btn-primary" onClick={() => goTo(nextPart[0])}>
                Next: {nextPart[1]}
              </button>
            ) : (
              isSiteHR && needed.length > 0 && (
                <button type="button" className="btn-primary" disabled={saving} onClick={handleSubmit}>
                  Submit for verification
                </button>
              )
            )}
          </div>
        </div>

        <NeededList needed={needed} onSelect={goTo}>
          {isAdmin ? (
            <p className="mt-3 text-[13px] text-ink-500 dark:text-ink-300">
              Site HR submits the form once it is complete.
            </p>
          ) : (
            needed.length === 0 && (
              <button type="button" className="btn-primary w-full" disabled={saving} onClick={handleSubmit}>
                {saving ? "Please wait..." : "Submit for verification"}
              </button>
            )
          )}
        </NeededList>
      </div>
    </div>
  );
}
