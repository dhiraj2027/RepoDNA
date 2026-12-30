import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
export const api = axios.create({ baseURL: '/api/v1/repositories', timeout: 130000 })
api.interceptors.response.use(
  (r) => r.data,
  (e) =>
    Promise.reject(
      new Error(e.response?.data?.error || 'Cannot reach the local API. Check that it is running.'),
    ),
)
export function useData(path, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api.get(path),
    enabled,
    staleTime: 60000,
    retry: false,
  })
}
export const link = (id, page = '', node = '', line = 1) =>
  '/repo/' + id + '/' + page + (node ? '?node=' + encodeURIComponent(node) + '&line=' + line : '')
export const title = (url) =>
  url === 'demo' ? 'demo/orbit-store' : url.replace('https://github.com/', '')
