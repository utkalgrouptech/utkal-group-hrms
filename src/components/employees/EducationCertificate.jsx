import Badge from "../ui/Badge";

const STATUS = { UPLOADED: "Uploaded", VERIFIED: "Verified", REJECTED: "Rejected" };

// The certificate of one education entry: what is saved, and a file picker
// until HQ has verified it.
export default function EducationCertificate({ document, file, saving, onChoose, onUpload }) {
  return (
    <>
      <p className="label">Education Certificate</p>

      {document && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-700 dark:text-ink-200">
          <span className="break-all">{document.fileName}</span>
          <Badge status={STATUS[document.status] || document.status} />
        </div>
      )}
      {document?.status === "REJECTED" && document.remarks && (
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">{document.remarks}</p>
      )}

      {document?.status !== "VERIFIED" && (
        <>
          <input
            // Cleared once the chosen file has been uploaded.
            key={document?._id || "empty"}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            aria-label={document ? "Replace education certificate" : "Education certificate"}
            className={`input ${document ? "mt-3" : ""}`}
            onChange={(event) => onChoose(event.target.files?.[0] || null)}
          />
          <p className="mt-2 text-xs text-ink-500 dark:text-ink-300">
            PDF, JPG or PNG.{" "}
            {file
              ? "It is also saved when you save or submit the application."
              : document && "Choose another file to replace this one."}
          </p>
          <button
            type="button"
            disabled={saving || !file}
            onClick={onUpload}
            className="btn-outline mt-3"
          >
            {saving && file ? "Uploading..." : "Upload Certificate"}
          </button>
        </>
      )}
    </>
  );
}
