import { useState } from 'react';
import api, { UPLOAD } from '../lib/api';
import { imageProblem, shrinkImage } from '../lib/files';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const MAX_SIDE = { avatar: 800, cover: 1800 };
const LABEL = { avatar: 'Photo', cover: 'Cover' };

// upload or remove my own "avatar" / "cover", used by the profile page and settings
export default function useProfileImage(onChanged) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(null); // which one is being saved

  const run = async (kind, request, done) => {
    setBusy(kind);
    try {
      const { data } = await request();
      setUser(data.user);
      onChanged?.(data.user);
      toast(`${LABEL[kind]} ${done}`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const upload = (kind, file) => {
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return toast(problem, 'error');
    const send = async () => {
      const fd = new FormData();
      fd.append(kind, await shrinkImage(file, MAX_SIDE[kind]));
      return api.post(`/users/me/${kind}`, fd, UPLOAD);
    };
    return run(kind, send, 'updated');
  };
  const remove = (kind) => run(kind, () => api.delete(`/users/me/${kind}`), 'removed');

  return { upload, remove, busy };
}
