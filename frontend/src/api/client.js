import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 180000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('nikestock_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = error?.config?.url || ''
    if (status === 401 && !url.includes('/auth/login')) {
      localStorage.removeItem('nikestock_token')
      localStorage.removeItem('nikestock_user')
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  },
)

export function errMsg(error) {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join(', ')
  }
  if (error?.code === 'ECONNABORTED') return 'Permintaan melebihi batas waktu. Coba lagi.'
  if (!error?.response) {
    return 'Tidak dapat terhubung ke server API. Pastikan backend berjalan dan dapat diakses, lalu coba lagi.'
  }
  return error?.message || 'Terjadi kesalahan pada server'
}

export async function downloadFile(path, filename) {
  const response = await api.get(path, { responseType: 'blob' })
  const blobUrl = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(blobUrl)
}

export default api
