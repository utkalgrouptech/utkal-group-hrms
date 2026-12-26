// The number WhatsApp needs: country code and digits only. Indian mobile
// numbers are typed in many ways, such as "98765 43210" or "+91-9876543210".
// Returns "" when it is not a mobile number.
export const whatsappNumber = (value) => {
  const digits = String(value || "").replace(/\D/g, "").replace(/^0+/, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(local) ? `91${local}` : "";
};
