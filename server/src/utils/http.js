// Error with an HTTP status, for messages that are safe to show the user.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps an async handler so every failure becomes a JSON response.
export const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error.status) {
      return res
        .status(error.status)
        .json({ success: false, message: error.message });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)
          .map((item) => item.message)
          .join(" "),
      });
    }

    console.error(`${req.method} ${req.originalUrl} failed:`, error);

    return res
      .status(500)
      .json({ success: false, message: "Something went wrong on the server" });
  }
};

// HQ and the Accounts team
export const requirePay = (req, res, next) =>
  ["SUPER_ADMIN", "ADMIN", "ACCOUNTS"].includes(req.admin?.role)
    ? next()
    : res.status(403).json({ success: false, message: "Only HQ and Accounts can do this" });

export const requireHQ = (req, res, next) =>
  ["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)
    ? next()
    : res.status(403).json({
        success: false,
        message: "Only HQ Admin or Super Admin can do this",
      });
