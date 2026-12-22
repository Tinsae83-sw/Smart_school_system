import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Downloads a PDF that needs the sign-in token and hands it to the share sheet,
 * where it can be opened, saved or sent. Rejects when the server refuses it.
 */
export async function downloadPdf(url: string, token: string, fileName: string): Promise<void> {
  const file = await File.downloadFileAsync(url, new File(Paths.cache, fileName), {
    headers: { Authorization: `Bearer ${token}` },
    idempotent: true,
  });
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: fileName,
  });
}
