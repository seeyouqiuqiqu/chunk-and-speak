export async function api(path, options = {}) {
  const base = import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/,'') || ''
  const response = await fetch(`${base}/api${path}`, {credentials:'include', ...options, headers:{'Content-Type':'application/json',...options.headers}})
  if (response.status === 204) return null
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || '请求失败，请重试')
  return data
}
