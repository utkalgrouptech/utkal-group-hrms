import { useEffect, useState } from "react";
import Modal from "../ui/Modal";
import Icon from "../ui/Icon";
import { fetchFile, saveBlob } from "../../utils/download";
import { joiningKitFileName, joiningKitTitle } from "../../../server/src/utils/joiningKitName.js";

// Shows the joining kit PDF of an approved employee, with a download button.
export default function JoiningKitViewer({ employee, onClose }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let closed = false;
    let url = "";

    fetchFile(`/employees/${employee._id}/joining-kit`)
      .then((blob) => {
        if (closed) return;
        url = URL.createObjectURL(blob);
        setFile({ blob, url });
      })
      .catch((err) => !closed && setError(err.message));

    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [employee._id]);

  return (
    <Modal
      open
      wide="extra"
      title="Joining Kit"
      subtitle={joiningKitTitle(employee)}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline hidden sm:inline-flex" onClick={onClose}>
            Close
          </button>
          {file && (
            <a href={file.url} target="_blank" rel="noreferrer" className="btn-outline">
              Open in new tab
            </a>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={!file}
            onClick={() => saveBlob(file.blob, joiningKitFileName(employee))}
          >
            <Icon name="download" className="h-4 w-4" />
            Download PDF
          </button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </p>
      ) : file ? (
        <iframe
          // The browser's own toolbar would save the PDF under a random name.
          src={`${file.url}#toolbar=0`}
          title="Joining kit PDF"
          className="h-[65vh] w-full rounded-lg border border-ink-200 bg-white dark:border-ink-700"
        />
      ) : (
        <p className="py-10 text-center text-sm text-ink-500 dark:text-ink-300">
          Preparing PDF...
        </p>
      )}
    </Modal>
  );
}
