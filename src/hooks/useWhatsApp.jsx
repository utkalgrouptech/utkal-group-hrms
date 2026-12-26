import { useState } from "react";
import { createPortal } from "react-dom";
import api from "../api/axios";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import { fetchFile, saveBlob } from "../utils/download";
import { errorMessage } from "../utils/format";

const onPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent);
const chatLink = ({ phone, text }) =>
  onPhone()
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;

// Must be called straight from the click, or the browser blocks the new tab.
const openTab = () => {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  return tab;
};

/**
 * Opens WhatsApp with the message already written, from the user's own
 * WhatsApp. They press Send there, so no paid service is needed.
 *
 *   const whatsapp = useWhatsApp(reload);
 *   whatsapp.send({ type: "PAYSLIP", id });            the message, with a link to the PDF
 *   whatsapp.send({ ... }, { path, name });            the PDF file itself
 *   {whatsapp.dialog}                                  once, anywhere in the page
 */
export default function useWhatsApp(onSent = () => {}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // { kind: "number" | "open" | "share" | "attach" | "problem", ... }
  const [ask, setAsk] = useState(null);
  const [number, setNumber] = useState("");

  const share = async (blob, name, text) => {
    try {
      await navigator.share({ files: [new File([blob], name, { type: "application/pdf" })], text });
      setAsk(null);
    } catch (err) {
      // The phone allows sharing only right after a tap, so ask for another one.
      if (err.name === "NotAllowedError") setAsk({ kind: "share", blob, name, text });
    }
  };

  const run = async (message, file, tab) => {
    try {
      setBusy(true);
      setError("");
      const [{ data }, blob] = await Promise.all([
        api.post("/messages", message),
        file ? fetchFile(file.path) : null,
      ]);
      const shareable =
        blob && onPhone() && navigator.canShare?.({ files: [new File([blob], file.name, { type: "application/pdf" })] });
      if (shareable) {
        tab?.close();
        await share(blob, file.name, data.text);
        onSent();
        return;
      }
      if (!data.phone) {
        tab?.close();
        setNumber("");
        setAsk({ kind: "number", message, file, ...data });
        return;
      }
      if (blob) saveBlob(blob, file.name);
      const link = chatLink(data);
      if (tab) tab.location.href = link;
      if (blob) setAsk({ kind: "attach", link: tab ? "" : link, name: file.name });
      else setAsk(tab ? null : { kind: "open", link, name: data.name });
      onSent();
    } catch (err) {
      tab?.close();
      setAsk({ kind: "problem", text: errorMessage(err, err.response ? "The message could not be written." : err.message) });
    } finally {
      setBusy(false);
    }
  };

  const send = (message, file) => run(message, file, openTab());

  const saveNumber = async (event) => {
    event.preventDefault();
    const tab = openTab();
    try {
      setBusy(true);
      setError("");
      await api.post("/messages/number", { employee: ask.employee, number });
    } catch (err) {
      tab?.close();
      setError(errorMessage(err, "Could not save the number."));
      setBusy(false);
      return;
    }
    await run(ask.message, ask.file, tab);
  };

  const close = () => setAsk(null);
  const openLink = ask?.link && (
    <a href={ask.link} target="_blank" rel="noreferrer" className="btn-good" onClick={close}>
      <Icon name="chat" size={16} /> Open WhatsApp
    </a>
  );
  const DIALOGS = {
    number: {
      title: "WhatsApp number",
      footer: (
        <>
          <button type="button" className="btn-outline" onClick={close}>Cancel</button>
          <button type="submit" form="whatsapp-number" className="btn-good" disabled={busy}>Save and open WhatsApp</button>
        </>
      ),
      body: () => (
        <form id="whatsapp-number" onSubmit={saveNumber} className="space-y-4">
          <p className="text-sm text-ink-600 dark:text-ink-300">There is no usable mobile number for {ask.name} yet.</p>
          <FormField label="Mobile number with WhatsApp" type="tel" inputMode="numeric" required autoFocus placeholder="10 digits" value={number} onChange={(event) => setNumber(event.target.value)} />
          <Notice>{error}</Notice>
        </form>
      ),
    },
    open: {
      title: "Open WhatsApp",
      footer: openLink,
      body: () => <p className="text-sm text-ink-600 dark:text-ink-300">Your browser stopped the new tab. The message for {ask.name} is ready.</p>,
    },
    share: {
      title: "The PDF is ready",
      footer: <button type="button" className="btn-good" onClick={() => share(ask.blob, ask.name, ask.text)}>Share PDF</button>,
      body: () => <p className="text-sm text-ink-600 dark:text-ink-300">Choose WhatsApp and then the employee.</p>,
    },
    attach: {
      title: "Attach the PDF",
      footer: openLink || <button type="button" className="btn-primary" onClick={close}>OK</button>,
      body: () => (
        <p className="text-sm text-ink-600 dark:text-ink-300">
          <strong className="text-ink-900 dark:text-white">{ask.name}</strong> is in your Downloads folder. Drag it into the
          WhatsApp chat that opened, then press Send.
        </p>
      ),
    },
    problem: {
      title: "Not sent",
      footer: <button type="button" className="btn-primary" onClick={close}>OK</button>,
      body: () => <Notice>{ask.text}</Notice>,
    },
  };
  const shown = ask && DIALOGS[ask.kind];

  return {
    busy,
    send,
    // On the page itself, so a table or another dialog around it does not matter
    dialog:
      shown &&
      createPortal(
        <Modal open onClose={close} title={shown.title} footer={shown.footer}>{shown.body()}</Modal>,
        document.body
      ),
  };
}
