import api from './api';

/** Downloads the Excel backup through the browser. */
export async function downloadExcel() {
  const response = await api.get('/export/excel', { responseType: 'blob', timeout: 60000 });
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const name = match ? match[1] : 'worker-pay-book.xlsx';
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}
