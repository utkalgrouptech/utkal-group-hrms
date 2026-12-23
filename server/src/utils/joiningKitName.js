// "Rakesh Sahoo · UG-2601": the joining kit's title and download name.
// Shared by the API and the web app.
export const joiningKitTitle = (employee) =>
  `${employee.personalDetails?.name?.trim() || "Employee"} · ${employee.employeeId}`;

// Windows does not allow these characters in a file name.
export const joiningKitFileName = (employee) =>
  `${joiningKitTitle(employee).replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
