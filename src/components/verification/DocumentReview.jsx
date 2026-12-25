import { useEffect, useState } from "react";
import { fetchFile, saveBlob } from "../../utils/download";
import { documentLabel } from "../../utils/documentLabel";
import { formatDate } from "../employees/EmployeeDetails";
import Icon from "../ui/Icon";
import Pill from "../ui/Pill";

const STATUS = {
  UPLOADED: ["To check", "orange"],
  VERIFIED: ["Verified", "green"],
  REJECTED: ["Rejected", "red"],
  PENDING: ["Pending", "gray"],
};

// The file itself, shown next to the buttons so HQ does not have to open it.
function Preview({ path, name }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let url = "";
    let left = false;
    setFile(null);
    setError("");
    fetchFile(path)
      .then((blob) => {
        if (left) return;
        url = URL.createObjectURL(blob);
        setFile({ url, type: blob.type });
      })
      .catch((err) => !left && setError(err.message));
    return () => {
      left = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  const frame = "flex h-[340px] items-center justify-center overflow-hidden rounded-xl border border-ink-100 bg-ink-50 text-sm text-ink-500 dark:border-ink-800 dark:bg-ink-950/40 dark:text-ink-300 xl:h-[400px]";
  if (error) return <p className={`${frame} px-6 text-center`}>{error}</p>;
  if (!file) return <p className={frame}>Loading {name}...</p>;
  if (file.type.startsWith("image/")) {
    return (
      <a className={frame} href={file.url} target="_blank" rel="noreferrer" title="Open full size">
        <img src={file.url} alt={name} className="h-full w-full object-contain" />
      </a>
    );
  }
  if (file.type === "application/pdf") {
    return <iframe src={file.url} title={name} className={`${frame} w-full bg-white`} />;
  }
  return <p className={`${frame} px-6 text-center`}>This type of file cannot be shown here. Use Download.</p>;
}

/**
 * The documents of one application: the list, the open file and what to do.
 * @param canReview  the application is under verification
 * @param onDecide   (document, "VERIFIED" | "REJECTED", remarks) => saved or not
 */
export default function DocumentReview({ employee, documents, canReview, busy, onDecide, onError }) {
  const firstToCheck = documents.find((document) => document.status === "UPLOADED") || documents[0];
  const [openId, setOpenId] = useState(firstToCheck?._id);
  const [remarks, setRemarks] = useState(null); // null = the reject form is closed

  const open = documents.find((document) => document._id === openId) || firstToCheck;
  if (!open) {
    return (
      <p className="rounded-xl border border-dashed border-ink-200 p-8 text-center text-sm text-ink-500 dark:border-ink-700 dark:text-ink-300">
        No documents uploaded for this employee.
      </p>
    );
  }

  const label = (document) => documentLabel(document, employee.educationDetails);
  const path = `/employees/${employee._id}/documents/${open._id}/download`;
  const show = (id) => {
    setOpenId(id);
    setRemarks(null);
  };

  // The next one still to check, or simply the next in the list
  const position = documents.indexOf(open);
  const following = [...documents.slice(position + 1), ...documents.slice(0, position)];
  const next = following.find((document) => document.status === "UPLOADED") || following[0];

  const decide = async (status) => {
    const saved = await onDecide(open, status, status === "REJECTED" ? remarks.trim() : "");
    if (saved && next?.status === "UPLOADED") show(next._id);
    else if (saved) setRemarks(null);
  };

  const download = async () => {
    try {
      saveBlob(await fetchFile(path), open.fileName || open.documentName || "document");
    } catch (error) {
      onError(error.message);
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-[210px_minmax(0,1fr)]">
      <ul className="space-y-2" aria-label="Documents">
        {documents.map((document) => {
          const [text, tone] = STATUS[document.status] || [document.status, "gray"];
          const active = document._id === open._id;
          return (
            <li key={document._id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => show(document._id)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  active
                    ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-ink-800 dark:text-white"
                    : "border-ink-100 text-ink-700 hover:border-brand-300 dark:border-ink-800 dark:text-ink-200"
                }`}
              >
                <span className="min-w-0 break-words">{label(document)}</span>
                <Pill tone={tone}>{text}</Pill>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="min-w-0 space-y-3">
        <Preview path={path} name={label(open)} />
        <p className="break-all text-xs text-ink-500 dark:text-ink-300">
          {open.fileName || "Document file"}, uploaded {formatDate(open.uploadedAt)}
        </p>
        {open.remarks && (
          <p className="rounded-lg bg-red-50 p-3 text-[13px] text-red-700 dark:bg-red-950/30 dark:text-red-300">
            <strong>Rejected:</strong> {open.remarks}
          </p>
        )}

        {remarks === null ? (
          <div className="flex flex-wrap gap-2">
            {canReview && open.status === "UPLOADED" && (
              <>
                <button type="button" className="btn-good" disabled={busy} onClick={() => decide("VERIFIED")}>
                  <Icon name="tick" size={16} /> Verify
                </button>
                <button type="button" className="btn-bad" disabled={busy} onClick={() => setRemarks("")}>Reject</button>
              </>
            )}
            <button type="button" className="btn-ghost" onClick={download}>
              <Icon name="download" size={16} /> Download
            </button>
            {next && (
              <button type="button" className="btn-outline ml-auto" onClick={() => show(next._id)}>
                Next document <Icon name="right" size={16} />
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-red-200 p-4 dark:border-red-900">
            <label className="label" htmlFor="document-remarks">What is wrong with this document? *</label>
            <textarea id="document-remarks" className="input" rows={3} autoFocus value={remarks} onChange={(event) => setRemarks(event.target.value)} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-danger" disabled={busy || !remarks.trim()} onClick={() => decide("REJECTED")}>Reject document</button>
              <button type="button" className="btn-outline" disabled={busy} onClick={() => setRemarks(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
