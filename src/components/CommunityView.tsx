import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Camera,
  Heart,
  ImagePlus,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  CommunityPostType,
  DashboardPayload,
} from '../types';
import { apiFetch } from '../lib/apiClient';

interface CommunityViewProps {
  dashboard: DashboardPayload;
}

const POST_TYPE_LABELS: Record<CommunityPostType, string> = {
  progress_photo: 'Progress Photo',
  journey: 'Journey',
  blog: 'Fitness Blog',
  meal_prep: 'Meal Prep',
};

const PRESET_PHOTOS = [
  {
    label: 'Gym Lift Session',
    url: '/src/assets/images/community_gym_progress_1796537079312.jpg',
  },
  {
    label: 'High-Protein Meal Prep',
    url: '/src/assets/images/community_meal_prep_1796537078598.jpg',
  },
  {
    label: 'Dawn Track Run',
    url: '/src/assets/images/community_morning_run_1796537079031.jpg',
  },
];

function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function CommunityView({ dashboard }: CommunityViewProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Composer Modal
  const [showComposer, setShowComposer] = useState(false);
  const [postType, setPostType] = useState<CommunityPostType>('progress_photo');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [blogBody, setBlogBody] = useState('');
  const [metricHighlight, setMetricHighlight] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Expanded stories & comment drafts per post
  const [expandedStories, setExpandedStories] = useState<Record<number, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<number, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  async function loadPosts(activeFilter: string = filter) {
    setLoading(true);
    try {
      const apiCat = activeFilter === 'saved' ? 'all' : activeFilter;
      const res = await apiFetch(`/api/community/posts?category=${encodeURIComponent(apiCat)}`);
      if (!res.ok) throw new Error('Could not load Fit Club feed.');
      const data = (await res.json()) as CommunityPost[];
      setPosts(activeFilter === 'saved' ? data.filter((p) => p.bookmarked === 1) : data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts(filter);
  }, [filter]);

  function openPrefilledProgressModal() {
    const { profile, summary, habit_score } = dashboard;
    setPostType('progress_photo');
    setTitle(`Daily Check-In: ${summary.calories_consumed} kcal & ${habit_score.streak_days}-Day Streak`);
    setCaption(
      `Staying locked in on my ${profile.goal.replace('_', ' ')} goal. Hit ${Math.round(
        summary.protein_g
      )}g protein today with a ${habit_score.total_score}/100 Habit Score.`
    );
    setMetricHighlight(
      `${profile.weight_kg} kg · ${habit_score.streak_days}d Streak · ${Math.round(summary.protein_g)}g Protein`
    );
    setBlogBody('');
    setImageUrl('');
    setShowComposer(true);
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      setErrorMsg('Please select an image smaller than 3.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreatePost(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !caption.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/community/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          post_type: postType,
          title: title.trim(),
          caption: caption.trim(),
          blog_body: blogBody.trim(),
          metric_highlight: metricHighlight.trim(),
          image_url: imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not publish post.');
      setShowComposer(false);
      setTitle('');
      setCaption('');
      setBlogBody('');
      setMetricHighlight('');
      setImageUrl('');
      await loadPosts(filter);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleLike(postId: number) {
    const res = await apiFetch(`/api/community/posts/${postId}/like`, { method: 'POST' });
    if (res.ok) {
      const updated = (await res.json()) as CommunityPost;
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    }
  }

  async function handleToggleBookmark(postId: number) {
    const res = await apiFetch(`/api/community/posts/${postId}/bookmark`, { method: 'POST' });
    if (res.ok) {
      const updated = (await res.json()) as CommunityPost;
      setPosts((prev) =>
        filter === 'saved'
          ? prev.filter((p) => p.id !== postId || updated.bookmarked === 1)
          : prev.map((p) => (p.id === postId ? updated : p))
      );
    }
  }

  async function handleAddComment(e: FormEvent, postId: number) {
    e.preventDefault();
    const content = (commentDrafts[postId] ?? '').trim();
    if (!content) return;
    const res = await apiFetch(`/api/community/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (res.ok) {
      const comment = await res.json();
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, comment] } : p))
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    }
  }

  async function handleDeletePost(postId: number) {
    const res = await apiFetch(`/api/community/posts/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Feed Filter Bar + Create Post Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg overflow-x-auto">
          {[
            { key: 'all', label: 'All Feed' },
            { key: 'progress_photo', label: 'Progress Photos' },
            { key: 'journey', label: 'Journeys' },
            { key: 'blog', label: 'Blogs' },
            { key: 'meal_prep', label: 'Meal Prep' },
            { key: 'saved', label: 'Saved' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.key
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowComposer(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Post / Blog
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-400 hover:text-red-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Instagram-Style Social Feed */}
        <section className="xl:col-span-8 space-y-6">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-96 bg-slate-900 border border-slate-800 rounded-xl" />
              <div className="h-72 bg-slate-900 border border-slate-800 rounded-xl" />
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center space-y-3">
              <Camera className="w-8 h-8 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-semibold text-slate-100">
                No Posts in This Category Yet
              </h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Share your workout progress photo, transformation story, or nutrition blog with the Fit Club community.
              </p>
              <button
                onClick={() => setShowComposer(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Post
              </button>
            </div>
          ) : (
            posts.map((post) => {
              const isExpanded = Boolean(expandedStories[post.id]);
              const commentsOpen = Boolean(openComments[post.id]) || post.comments.length <= 2;
              const imgError = Boolean(failedImages[post.id]);

              return (
                <article
                  key={post.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden"
                >
                  {/* Post Header */}
                  <div className="px-5 py-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {post.author_avatar ? (
                        <img
                          src={post.author_avatar}
                          alt={post.author_name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center shrink-0">
                          {post.author_name
                            .split(' ')
                            .map((w) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-100">
                            {post.author_name}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            {post.author_handle}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          {POST_TYPE_LABELS[post.post_type]} · {formatRelativeTime(post.created_at)}
                          {post.metric_highlight ? ` · ${post.metric_highlight}` : ''}
                        </p>
                      </div>
                    </div>

                    {post.is_own === 1 && (
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        title="Delete post"
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Progress / Meal / Run Photo */}
                  {post.image_url && (
                    <div className="bg-slate-950 border-y border-slate-800">
                      {!imgError ? (
                        <img
                          src={post.image_url}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [post.id]: true }))
                          }
                          className="w-full max-h-[480px] object-cover"
                        />
                      ) : (
                        <div className="h-56 flex flex-col items-center justify-center text-slate-500 gap-2">
                          <Camera className="w-7 h-7" />
                          <span className="text-xs">{post.title}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Engagement Bar & Body */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-5">
                        <button
                          onClick={() => handleToggleLike(post.id)}
                          className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors cursor-pointer ${
                            post.liked_by_me
                              ? 'text-rose-400'
                              : 'text-slate-300 hover:text-rose-400'
                          }`}
                        >
                          <Heart
                            className={`w-5 h-5 ${post.liked_by_me ? 'fill-rose-400' : ''}`}
                          />
                          <span className="font-mono tabular-nums">{post.likes_count}</span>
                        </button>

                        <button
                          onClick={() =>
                            setOpenComments((prev) => ({
                              ...prev,
                              [post.id]: !commentsOpen,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5" />
                          <span className="font-mono tabular-nums">{post.comments.length}</span>
                        </button>

                        {post.blog_body && (
                          <button
                            onClick={() =>
                              setExpandedStories((prev) => ({
                                ...prev,
                                [post.id]: !isExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" />
                            {isExpanded ? 'Hide Full Story' : 'Read Full Story'}
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => handleToggleBookmark(post.id)}
                        title={post.bookmarked ? 'Remove bookmark' : 'Save post'}
                        className={`p-1 transition-colors cursor-pointer ${
                          post.bookmarked
                            ? 'text-emerald-400'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Bookmark
                          className={`w-5 h-5 ${post.bookmarked ? 'fill-emerald-400' : ''}`}
                        />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-slate-100">{post.title}</h3>
                      <p className="text-sm text-slate-300 leading-relaxed">{post.caption}</p>
                    </div>

                    {/* Full Blog / Journey Article Expansion */}
                    {post.blog_body && isExpanded && (
                      <div className="pt-3 mt-3 border-t border-slate-800 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {post.blog_body}
                      </div>
                    )}

                    {/* Comments Thread */}
                    {commentsOpen && (
                      <div className="pt-3 mt-3 border-t border-slate-800 space-y-2.5">
                        {post.comments.length > 0 && (
                          <div className="space-y-1.5">
                            {post.comments.map((c) => (
                              <p key={c.id} className="text-xs text-slate-300 leading-relaxed">
                                <strong className="text-slate-100 font-semibold mr-1.5">
                                  {c.author_name}
                                </strong>
                                {c.content}
                              </p>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => handleAddComment(e, post.id)}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={commentDrafts[post.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder="Write encouragement or ask a question..."
                            className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="submit"
                            disabled={!(commentDrafts[post.id] ?? '').trim()}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                          >
                            Post
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Right Club Sidebar */}
        <aside className="xl:col-span-4 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/src/assets/images/avatar_fitclub_member_1796536595887.jpg"
                alt={dashboard.profile.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-slate-700 shrink-0"
              />
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-100 truncate">
                  {dashboard.profile.name}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  {dashboard.profile.weight_kg} kg · Target {dashboard.profile.target_weight_kg} kg
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-800 text-center">
              <div>
                <span className="text-xs text-slate-400 block">Streak</span>
                <span className="text-base font-bold font-mono tabular-nums text-emerald-400">
                  {dashboard.habit_score.streak_days}d
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Habit Score</span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-100">
                  {dashboard.habit_score.total_score}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Posts</span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-100">
                  {posts.length}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={openPrefilledProgressModal}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Share Today's Progress
              </button>
              <button
                onClick={() => {
                  setPostType('blog');
                  setTitle('');
                  setCaption('');
                  setBlogBody('');
                  setMetricHighlight('');
                  setImageUrl('');
                  setShowComposer(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Write a Journey or Blog
              </button>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Fit Club Community Guidelines</h3>
            <div className="divide-y divide-slate-800 text-xs text-slate-400">
              <p className="py-2">
                Share authentic progress photos, PRs, Indian high-protein meal prep, and training lessons.
              </p>
              <p className="py-2">
                Attach real macro or weight milestones to help fellow members learn from your routine.
              </p>
              <p className="py-2">
                Support every pace—fat loss, muscle gain, or morning consistency streaks.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Post Composer Modal */}
      {showComposer && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Fit Club Post"
        >
          <form
            onSubmit={handleCreatePost}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-100">Share to Fit Club</h3>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              {(Object.keys(POST_TYPE_LABELS) as CommunityPostType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPostType(key)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    postType === key
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {POST_TYPE_LABELS[key]}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Headline / Title
              </label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 8 Weeks Down: First 5K Under 26 Minutes"
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Caption / Summary
              </label>
              <textarea
                required
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share your mindset, workout split, or nutrition takeaway..."
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Full Blog / Journey Details (optional)
              </label>
              <textarea
                rows={4}
                value={blogBody}
                onChange={(e) => setBlogBody(e.target.value)}
                placeholder="Write out your step-by-step routine, meal swaps, or weekly lessons..."
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Milestone Highlight (optional)
              </label>
              <input
                type="text"
                value={metricHighlight}
                onChange={(e) => setMetricHighlight(e.target.value)}
                placeholder="e.g., -4.2 kg · 140g Protein/day · 21d Streak"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Photo Upload + Quick Gallery */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">
                  Progress or Meal Photo (optional)
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="text-xs text-slate-400 hover:text-red-400 cursor-pointer"
                  >
                    Remove Photo
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {PRESET_PHOTOS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setImageUrl(preset.url)}
                    className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                      imageUrl === preset.url
                        ? 'border-emerald-500 bg-emerald-950/50 text-emerald-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {imageUrl && (
                <div className="mt-2 rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                  <img
                    src={imageUrl}
                    alt="Selected post preview"
                    className="w-full max-h-52 object-cover"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Publishing...' : 'Publish to Fit Club'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
