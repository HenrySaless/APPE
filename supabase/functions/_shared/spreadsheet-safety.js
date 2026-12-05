export function spreadsheetText(value) {
  const text = String(value ?? "")
  return /^(?:[\u0000-\u0020]*[=+\-@]|[\t\r\n])/.test(text) ? `'${text}` : text
}
