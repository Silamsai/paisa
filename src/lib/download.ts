/** Saves a file on the device. */
export function downloadFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some phones start saving a moment after the click
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
