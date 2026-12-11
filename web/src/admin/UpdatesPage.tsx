import React, { useState } from 'react';
import { getUpdates, addUpdate, updatePost, deleteUpdate, UpdatePost } from '../store/dataStore';
import { normalizeDriveImageUrl, uploadPublicMediaImage } from '../store/mediaUpload';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { confirmAction } from './ui/feedback';

export const UpdatesPage: React.FC = () => {
  const [updates, setUpdates] = useState(getUpdates());
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<UpdatePost, 'id' | 'createdAt'>>({ title: '', description: '', type: 'announcement', image: '', images: [], videoUrl: '', published: true, showAsPopup: false });
  const [formError, setFormError] = useState('');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imagePreviewFailed, setImagePreviewFailed] = useState<number[]>([]);
  useBodyScrollLock(showForm);

  const refresh = () => setUpdates(getUpdates());

  const openCreate = () => {
    setForm({ title: '', description: '', type: 'announcement', image: '', images: [], videoUrl: '', published: true, showAsPopup: false });
    setFormError('');
    setImagePreviewFailed([]);
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (post: UpdatePost) => {
    setForm({ title: post.title, description: post.description, type: post.type, image: post.image || '', images: post.images?.length ? post.images : (post.image ? [post.image] : []), videoUrl: post.videoUrl || '', published: post.published, showAsPopup: post.showAsPopup || false });
    setFormError('');
    setImagePreviewFailed([]);
    setEditingId(post.id);
    setShowForm(true);
  };

  const handleSave = () => {
    if (!form.title.trim() || !form.description.trim()) {
      setFormError('Add a title and description before saving.');
      return;
    }
    const images = (form.images?.length ? form.images : (form.image ? [form.image] : []))
      .map(image => normalizeDriveImageUrl(image.trim()))
      .filter(Boolean);
    const data = { ...form, title: form.title.trim(), description: form.description.trim(), images, image: images[0] };
    if (editingId) {
      updatePost(editingId, data);
    } else {
      addUpdate(data);
    }
    refresh();
    setShowForm(false);
  };

  const handleImageUpload = async (files?: FileList) => {
    if (!files?.length) return;
    setIsUploadingImage(true);
    setFormError('');
    const uploadedUrls: string[] = [];
    const uploadErrors: string[] = [];
    try {
      for (const file of Array.from(files)) {
        try {
          const { url } = await uploadPublicMediaImage(file);
          uploadedUrls.push(url);
        } catch (error) {
          uploadErrors.push(error instanceof Error ? error.message : 'Could not upload this image.');
        }
      }
      if (uploadedUrls.length) {
        setForm(current => {
          const images = current.images?.length ? current.images : (current.image ? [current.image] : []);
          const nextImages = [...images, ...uploadedUrls];
          return { ...current, images: nextImages, image: nextImages[0] };
        });
        setImagePreviewFailed([]);
      }
      if (uploadErrors.length) setFormError(uploadErrors.join(' '));
    } finally {
      setIsUploadingImage(false);
    }
  };

  const updateImageUrl = (index: number, value: string) => {
    setForm(current => {
      const images = current.images?.length ? [...current.images] : (current.image ? [current.image] : []);
      images[index] = value;
      return { ...current, images, image: images[0] || '' };
    });
    setImagePreviewFailed(current => current.filter(failedIndex => failedIndex !== index));
  };

  const addImageUrl = () => {
    setForm(current => {
      const images = current.images?.length ? current.images : (current.image ? [current.image] : ['']);
      return { ...current, images: [...images, ''] };
    });
  };

  const removeImageUrl = (index: number) => {
    setForm(current => {
      const images = (current.images?.length ? current.images : (current.image ? [current.image] : []))
        .filter((_, imageIndex) => imageIndex !== index);
      return { ...current, images, image: images[0] || '' };
    });
    setImagePreviewFailed([]);
  };

  const handleDelete = (id: string) => {
    void confirmAction({ title: 'Delete this update?', message: 'It will be removed from the website.', confirmLabel: 'Delete', danger: true })
      .then(accepted => { if (accepted) { deleteUpdate(id); refresh(); } });
  };

  const togglePublish = (id: string, published: boolean) => {
    updatePost(id, { published: !published });
    refresh();
  };

  const typeLabels: Record<string, string> = { achievement: '🏆 Achievement', new_gear: '🎥 New Gear', recent_shoot: '🎬 Recent Shoot', announcement: '📢 Announcement' };
  const inputCls = "w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:border-gold focus:outline-none transition-colors";

  return (
    <div>
      <AdminPageHeading
        title="Updates & Feed"
        action={(
          <button onClick={openCreate} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-obsidian transition hover:bg-gold-light">
            <AdminIcon name="plus" className="h-4 w-4" /> New post
          </button>
        )}
      />

      {/* Form */}
      {showForm && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/80 p-2 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="update-form-title" className="mobile-dialog-panel my-0 max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6" onMouseDown={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id="update-form-title" className="modal-title text-lg font-bold">{editingId ? 'Edit' : 'New'} Post</h2>
              <ModalCloseButton label="Close update form" onClick={() => setShowForm(false)} />
            </div>
            <div className="space-y-3">
              <select value={form.type} onChange={e => {
                const type = e.target.value as UpdatePost['type'];
                setForm({ ...form, type, showAsPopup: type === 'announcement' || type === 'new_gear' ? form.showAsPopup : false });
              }} className={inputCls + ' appearance-none'}>
                <option value="achievement">🏆 Achievement</option>
                <option value="new_gear">🎥 New Gear Acquired</option>
                <option value="recent_shoot">🎬 Recent Shoot</option>
                <option value="announcement">📢 Announcement</option>
              </select>
              <input placeholder="Title" value={form.title} onChange={e => setForm({...form, title: e.target.value})} className={inputCls} />
              <textarea placeholder="Description" value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={3} className={inputCls + ' resize-none'} />
              <label className="block text-xs text-gray-400">
                Upload photos from this device (you can select multiple)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={isUploadingImage} onChange={e => { void handleImageUpload(e.currentTarget.files || undefined); e.currentTarget.value = ''; }} className="mt-2 block w-full text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-gold/10 file:px-3 file:py-2 file:font-semibold file:text-gold" />
              </label>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-gray-300">Image URLs (different angles)</p>
                  <button type="button" onClick={addImageUrl} className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-gold hover:border-gold/30">+ Add URL</button>
                </div>
                {(form.images?.length ? form.images : (form.image ? [form.image] : [''])).map((image, index) => (
                  <div key={index} className="space-y-2 rounded-xl border border-white/[0.07] bg-black/10 p-3">
                    <div className="flex gap-2">
                      <input
                        type="url"
                        placeholder={`Image URL ${index + 1} or public Google Drive link`}
                        value={image}
                        onChange={e => updateImageUrl(index, e.target.value)}
                        className={inputCls}
                      />
                      {(form.images?.length || form.image) && (
                        <button type="button" onClick={() => removeImageUrl(index)} aria-label={`Remove image ${index + 1}`} className="shrink-0 rounded-lg border border-rose-300/10 px-3 text-xs text-rose-300 hover:bg-rose-400/10">Remove</button>
                      )}
                    </div>
                    {image && !imagePreviewFailed.includes(index) && (
                      <img src={normalizeDriveImageUrl(image)} alt={`Post angle ${index + 1} preview`} onError={() => setImagePreviewFailed(current => current.includes(index) ? current : [...current, index])} className="max-h-48 w-full rounded-xl bg-black/20 p-1 object-contain" />
                    )}
                    {imagePreviewFailed.includes(index) && <p role="alert" className="text-xs text-amber-300">This image could not be previewed. Check that the link is public and points to an image.</p>}
                  </div>
                ))}
              </div>
              <p className="text-[10px] leading-5 text-gray-500">For Google Drive, set sharing to “Anyone with the link”. Direct image URLs work best.</p>
              {isUploadingImage && <p className="text-xs text-gray-400">Uploading image…</p>}
              <input placeholder="Video URL (optional)" value={form.videoUrl} onChange={e => setForm({...form, videoUrl: e.target.value})} className={inputCls} />
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={form.published} onChange={e => setForm({...form, published: e.target.checked})} className="accent-gold" />
                Publish immediately
              </label>
              {(form.type === 'new_gear' || form.type === 'announcement') && (
                <label className="flex items-start gap-2 rounded-xl border border-gold/20 bg-gold/5 p-3 text-sm text-gray-300">
                  <input type="checkbox" checked={form.showAsPopup} onChange={e => setForm({...form, showAsPopup: e.target.checked})} className="mt-1 accent-gold" />
                  <span><span className="block font-medium text-white">Show as a dismissible website pop-up</span><span className="mt-1 block text-xs text-gray-500">Visitors can close it. It appears only while this post is published.</span></span>
                </label>
              )}
            </div>
            {formError && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{formError}</p>}
            <div className="flex flex-col-reverse gap-3 mt-6 sm:flex-row">
              <button onClick={handleSave} disabled={isUploadingImage} className="flex-1 py-3 rounded-xl bg-gold text-obsidian font-bold text-sm disabled:opacity-50">Save</button>
              <button onClick={() => setShowForm(false)} className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* List */}
      {updates.length === 0 ? (
        <div className="text-center py-20 text-gray-500"><p className="text-4xl mb-3">📢</p><p>No posts yet. Create your first update.</p></div>
      ) : (
        <div className="admin-record-list">
          {[...updates].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(post => (
            <div key={post.id} className="admin-record-card flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:p-5">
              {post.image && <img src={post.image} alt="" className="h-20 w-20 flex-shrink-0 rounded-xl bg-black/10 p-1 object-contain" />}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="admin-badge bg-slate-500/10 text-slate-300">{typeLabels[post.type]}</span>
                  {post.images && post.images.length > 1 && <span className="admin-badge bg-slate-500/10 text-slate-300">{post.images.length} photos</span>}
                  <span className={`admin-badge ${post.published ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                    {post.published ? 'Published' : 'Draft'}
                  </span>
                  {post.showAsPopup && <span className="admin-badge bg-gold/10 text-gold">Popup</span>}
                </div>
                <h3 className="text-white font-semibold mt-1">{post.title}</h3>
                <p className="text-gray-500 text-xs mt-1 line-clamp-2">{post.description}</p>
                <p className="text-[10px] text-gray-600 mt-2">{new Date(post.createdAt).toLocaleDateString()}</p>
              </div>
              <div className="admin-list-actions grid grid-cols-3 gap-2 sm:flex sm:flex-col sm:flex-shrink-0">
                <button onClick={() => openEdit(post)} className="px-3 py-1.5 rounded-lg bg-white/5 text-gray-300 text-xs">Edit</button>
                <button onClick={() => togglePublish(post.id, post.published)} className="px-3 py-1.5 rounded-lg bg-white/5 text-gray-300 text-xs">{post.published ? 'Unpublish' : 'Publish'}</button>
                <button onClick={() => handleDelete(post.id)} className="px-3 py-1.5 rounded-lg bg-red-500/5 text-red-400 text-xs">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
