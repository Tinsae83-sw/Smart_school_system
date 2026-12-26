/**
 * Name of an uploaded file as the user knows it. Stored names also contain a
 * timestamp and random number, and private files start with the uploader's id.
 */
export function getFileName(url: string, fallback = "attachment"): string {
  const stored = url.split("?")[0].split("/").pop() || "";
  const name = stored
    .replace(/^u\d+-\d{13}-\d+-/, "")
    .replace(/-\d{13}-\d+(?=\.[^.]*$|$)/, "");
  return name || fallback;
}
