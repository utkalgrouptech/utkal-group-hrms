const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const DAYS = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth", "Thirteenth", "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth", "Eighteenth", "Nineteenth", "Twentieth"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const join = (...words) => words.filter(Boolean).join(" ");
const upTo99 = (n) => (n < 20 ? ONES[n] : join(TENS[Math.floor(n / 10)], ONES[n % 10]));

const dayInWords = (day) => {
  if (day <= 20) return DAYS[day];
  if (day === 30) return "Thirtieth";
  return `${TENS[Math.floor(day / 10)]} ${DAYS[day % 10]}`;
};

const yearInWords = (year) => {
  const rest = year % 100;
  if (year >= 2000) return join("Two Thousand", upTo99(rest));
  return join(upTo99(Math.floor(year / 100)), rest < 10 && "Hundred", upTo99(rest));
};

// "1995-01-31" or a Date -> "Thirty First January Nineteen Ninety Five".
// Empty when there is no complete date. Shared by the API and the web app.
export const dateInWords = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getUTCFullYear();
  if (year < 1900 || year > 2099) return "";
  return `${dayInWords(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]} ${yearInWords(year)}`;
};
