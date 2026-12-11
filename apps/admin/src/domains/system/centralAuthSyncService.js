import api from '../../api'

const path = '/admin/central-auth-sync'

export async function listSyncUsers(params, signal) {
  const { data } = await api.get(`${path}/users`, { params, signal })
  return data
}

export async function startSyncJob(operation, userId) {
  const body = userId === undefined ? { operation } : { operation, user_id: userId }
  const { data } = await api.post(`${path}/jobs`, body)
  return data
}

export async function getSyncJob(id, signal) {
  const { data } = await api.get(`${path}/jobs/${id}`, { signal })
  return data
}
