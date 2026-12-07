import React, { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FaPlus,
  FaPlay,
  FaPause,
  FaRedo,
  FaEdit,
  FaTrash,
  FaEye,
  FaBolt,
  FaCoins,
  FaFilter,
} from 'react-icons/fa';
import {
  listActivities,
  createActivity,
  updateActivity,
  deleteActivity,
} from '../../api';
import {
  ACTIVITY_TYPES,
  getActivityMeta,
  formatActivityDate,
  toDateInputValue,
  localDateInputToIso,
} from './activityConfig';
import { LoadingState, ErrorState, EmptyState } from './StateFeedback';
import ConfirmModal from './ConfirmModal';
import RewardModal from './RewardModal';

const PAGE_SIZE = 10;

function getInitialForm() {
  return {
    type: 'walking',
    title: '',
    duration: 30,
    distance: '',
    steps: '',
    exerciseName: '',
    sets: '',
    reps: '',
    weight: '',
    notes: '',
    date: toDateInputValue(),
  };
}

function formatSeconds(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function localFilterStartIso(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0).toISOString();
}

function localFilterEndIso(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).toISOString();
}

function mergeUniqueActivities(existing, incoming) {
  const seen = new Set(existing.map((a) => a._id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item._id)) {
      seen.add(item._id);
      merged.push(item);
    }
  }
  return merged;
}

export default function Activities({ onProgressionChange }) {
  const [activities, setActivities] = useState([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState(getInitialForm);
  const [formErrors, setFormErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filters
  const [filterType, setFilterType] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Optional Workout Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Modals
  const [rewardInfo, setRewardInfo] = useState(null);
  const [detailActivity, setDetailActivity] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);

  const buildFilterParams = useCallback(
    (targetPage) => {
      const params = { page: targetPage, limit: PAGE_SIZE };
      if (filterType) params.type = filterType;
      if (filterStartDate) params.startDate = localFilterStartIso(filterStartDate);
      if (filterEndDate) params.endDate = localFilterEndIso(filterEndDate);
      return params;
    },
    [filterType, filterStartDate, filterEndDate]
  );

  const loadActivitiesPage = useCallback(
    async (targetPage = 1, { append = false } = {}) => {
      if (append && loadingMoreRef.current) return;
      const reqId = ++requestSeqRef.current;
      try {
        if (append) {
          loadingMoreRef.current = true;
          setIsLoadingMore(true);
        } else {
          setIsLoading(true);
          setError(null);
        }

        const res = await listActivities(buildFilterParams(targetPage));
        if (!append && reqId !== requestSeqRef.current) return;
        const incoming = res.data.activities || [];
        const pag = res.data.pagination || {};

        setActivities((prev) => (append ? mergeUniqueActivities(prev, incoming) : incoming));
        setPage(pag.page || targetPage);
        setTotalCount(pag.total ?? incoming.length);
        setTotalPages(pag.pages || 1);
      } catch (err) {
        if (!append && reqId !== requestSeqRef.current) return;
        console.error('Failed to load activities:', err);
        if (append) {
          toast.error('Failed to load more activities.');
        } else {
          setError('Unable to load activity history. Please try again.');
        }
      } finally {
        if (append) {
          loadingMoreRef.current = false;
          setIsLoadingMore(false);
        } else if (reqId === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [buildFilterParams]
  );

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setPage(1);
    loadActivitiesPage(1, { append: false });
  }, [loadActivitiesPage]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const applyTimerToForm = () => {
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    setForm((prev) => ({ ...prev, duration: mins }));
    setTimerRunning(false);
    toast.success(`Applied ${mins} min from timer`);
  };

  const activeMeta = getActivityMeta(form.type);

  const validateForm = () => {
    const errs = {};
    const dur = Number(form.duration);
    if (!Number.isFinite(dur) || dur < 1 || dur > 1440) {
      errs.duration = 'Duration must be between 1 and 1440 minutes.';
    }
    if (form.distance !== '' && (Number(form.distance) < 0 || Number(form.distance) > 1000)) {
      errs.distance = 'Distance must be between 0 and 1000 km.';
    }
    if (form.steps !== '' && (Number(form.steps) < 0 || Number(form.steps) > 500000)) {
      errs.steps = 'Steps must be 0 or greater.';
    }
    if (form.sets !== '' && Number(form.sets) < 0) errs.sets = 'Sets cannot be negative.';
    if (form.reps !== '' && Number(form.reps) < 0) errs.reps = 'Reps cannot be negative.';
    if (form.weight !== '' && Number(form.weight) < 0) errs.weight = 'Weight cannot be negative.';
    if (!form.date) errs.date = 'Date is required.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleTypeSelect = (type) => {
    setForm((prev) => ({
      ...prev,
      type,
      distance: ['walking', 'running', 'cycling', 'other'].includes(type) ? prev.distance : '',
      steps: type === 'walking' ? prev.steps : '',
      exerciseName: type === 'strength' ? prev.exerciseName : '',
      sets: type === 'strength' ? prev.sets : '',
      reps: type === 'strength' ? prev.reps : '',
      weight: type === 'strength' ? prev.weight : '',
    }));
  };

  const matchesActiveFilters = (act) => {
    if (filterType && act.type !== filterType) return false;
    const actDate = new Date(act.date);
    if (filterStartDate) {
      const start = new Date(localFilterStartIso(filterStartDate));
      if (actDate < start) return false;
    }
    if (filterEndDate) {
      const end = new Date(localFilterEndIso(filterEndDate));
      if (actDate > end) return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const payload = {
        type: form.type,
        title: form.title,
        duration: Number(form.duration),
        distance: form.distance === '' ? 0 : Number(form.distance),
        steps: form.steps === '' ? 0 : Number(form.steps),
        exerciseName: form.exerciseName,
        sets: form.sets === '' ? 0 : Number(form.sets),
        reps: form.reps === '' ? 0 : Number(form.reps),
        weight: form.weight === '' ? 0 : Number(form.weight),
        notes: form.notes,
        date: localDateInputToIso(form.date),
      };

      if (editingId) {
        const res = await updateActivity(editingId, payload);
        const updatedAct = res.data.activity;
        toast.success('Activity updated and progression recalculated!');
        setEditingId(null);
        setForm(getInitialForm());

        if (updatedAct) {
          setActivities((prev) => {
            const without = prev.filter((a) => a._id !== updatedAct._id);
            if (!matchesActiveFilters(updatedAct)) {
              setTotalCount((c) => Math.max(0, c - 1));
              return without;
            }
            return [updatedAct, ...without].sort(
              (a, b) => new Date(b.date) - new Date(a.date)
            );
          });
        } else {
          await loadActivitiesPage(1, { append: false });
        }

        if (onProgressionChange) await onProgressionChange();
        if (res.data?.rewards) {
          setRewardInfo({
            title: 'Activity updated!',
            ...res.data.rewards,
          });
        }
      } else {
        payload.idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const res = await createActivity(payload);
        setForm(getInitialForm());
        setElapsedSeconds(0);
        setTimerRunning(false);
        await loadActivitiesPage(1, { append: false });
        if (onProgressionChange) await onProgressionChange();
        setRewardInfo({
          title: 'Activity completed!',
          ...res.data.rewards,
          newlyUnlockedAchievements: res.data.newlyUnlockedAchievements || [],
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save activity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEdit = (activity) => {
    setEditingId(activity._id);
    setForm({
      type: activity.type,
      title: activity.title || '',
      duration: activity.duration || 30,
      distance: activity.distance || '',
      steps: activity.steps || '',
      exerciseName: activity.exerciseName || '',
      sets: activity.sets || '',
      reps: activity.reps || '',
      weight: activity.weight || '',
      notes: activity.notes || '',
      date: toDateInputValue(activity.date),
    });
    document.querySelector('.main-content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(getInitialForm());
    setFormErrors({});
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const removedId = deleteTarget._id;
    try {
      await deleteActivity(removedId);
      toast.success('Activity deleted and rewards rolled back.');
      setDeleteTarget(null);
      if (editingId === removedId) cancelEdit();
      setActivities((prev) => prev.filter((a) => a._id !== removedId));
      setTotalCount((c) => Math.max(0, c - 1));
      if (onProgressionChange) await onProgressionChange();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete activity.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleLoadMore = () => {
    if (isLoadingMore || page >= totalPages) return;
    loadActivitiesPage(page + 1, { append: true });
  };

  const hasField = (field) => activeMeta.fields.includes(field);
  const hasMore = page < totalPages && activities.length < totalCount;

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">Track Activity</h1>
          <p className="rpg-page-subtitle">
            Record real-world workouts to earn XP, coins, attributes, and quest progress.
          </p>
        </div>
      </div>

      <div className="rpg-activities-layout">
        {/* Log / Edit Activity Form */}
        <section className="rpg-card rpg-sticky-panel" aria-label="Activity Form">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaPlus /> {editingId ? 'Edit Activity' : 'Log New Activity'}
            </h2>
            {editingId && (
              <button type="button" className="rpg-btn rpg-btn-ghost rpg-btn-sm" onClick={cancelEdit}>
                Cancel Edit
              </button>
            )}
          </div>

          {/* Optional Workout Timer */}
          {!editingId && (
            <div className="rpg-timer-bar" style={{ marginBottom: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--rpg-text-muted)', fontWeight: 600 }}>
                  OPTIONAL WORKOUT TIMER
                </div>
                <div className="rpg-timer-clock">{formatSeconds(elapsedSeconds)}</div>
              </div>
              <div className="rpg-item-actions">
                <button
                  type="button"
                  className="rpg-btn rpg-btn-secondary rpg-btn-sm"
                  onClick={() => setTimerRunning((r) => !r)}
                >
                  {timerRunning ? <><FaPause /> Pause</> : <><FaPlay /> Start</>}
                </button>
                <button
                  type="button"
                  className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                  onClick={() => {
                    setTimerRunning(false);
                    setElapsedSeconds(0);
                  }}
                >
                  <FaRedo /> Reset
                </button>
                {elapsedSeconds > 0 && (
                  <button
                    type="button"
                    className="rpg-btn rpg-btn-green rpg-btn-sm"
                    onClick={applyTimerToForm}
                  >
                    Use Time
                  </button>
                )}
              </div>
            </div>
          )}

          <form className="rpg-form" onSubmit={handleSubmit}>
            <div className="rpg-field">
              <label>Activity Type</label>
              <div className="rpg-type-pills" role="group" aria-label="Activity types">
                {ACTIVITY_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`rpg-type-pill ${form.type === t.value ? 'active' : ''}`}
                    onClick={() => handleTypeSelect(t.value)}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rpg-form-row">
              <div className="rpg-field">
                <label htmlFor="duration">Duration (minutes) *</label>
                <input
                  id="duration"
                  name="duration"
                  type="number"
                  min={1}
                  max={1440}
                  className="rpg-input"
                  value={form.duration}
                  onChange={handleFieldChange}
                  required
                />
                {formErrors.duration && <span className="rpg-field-error">{formErrors.duration}</span>}
              </div>

              <div className="rpg-field">
                <label htmlFor="date">Date *</label>
                <input
                  id="date"
                  name="date"
                  type="date"
                  className="rpg-input"
                  value={form.date}
                  onChange={handleFieldChange}
                  required
                />
                {formErrors.date && <span className="rpg-field-error">{formErrors.date}</span>}
              </div>
            </div>

            {hasField('distance') && (
              <div className="rpg-form-row">
                <div className="rpg-field">
                  <label htmlFor="distance">Distance (km)</label>
                  <input
                    id="distance"
                    name="distance"
                    type="number"
                    step="0.1"
                    min={0}
                    placeholder="e.g. 3.5"
                    className="rpg-input"
                    value={form.distance}
                    onChange={handleFieldChange}
                  />
                  {formErrors.distance && <span className="rpg-field-error">{formErrors.distance}</span>}
                </div>

                {hasField('steps') && (
                  <div className="rpg-field">
                    <label htmlFor="steps">Steps (optional)</label>
                    <input
                      id="steps"
                      name="steps"
                      type="number"
                      min={0}
                      placeholder="e.g. 4200"
                      className="rpg-input"
                      value={form.steps}
                      onChange={handleFieldChange}
                    />
                    {formErrors.steps && <span className="rpg-field-error">{formErrors.steps}</span>}
                  </div>
                )}
              </div>
            )}

            {hasField('exerciseName') && (
              <>
                <div className="rpg-field">
                  <label htmlFor="exerciseName">Exercise Name</label>
                  <input
                    id="exerciseName"
                    name="exerciseName"
                    type="text"
                    placeholder="e.g. Bench Press, Squats, Deadlifts"
                    className="rpg-input"
                    value={form.exerciseName}
                    onChange={handleFieldChange}
                    maxLength={100}
                  />
                </div>
                <div className="rpg-form-row">
                  <div className="rpg-field">
                    <label htmlFor="sets">Sets</label>
                    <input
                      id="sets"
                      name="sets"
                      type="number"
                      min={0}
                      placeholder="e.g. 4"
                      className="rpg-input"
                      value={form.sets}
                      onChange={handleFieldChange}
                    />
                  </div>
                  <div className="rpg-field">
                    <label htmlFor="reps">Reps</label>
                    <input
                      id="reps"
                      name="reps"
                      type="number"
                      min={0}
                      placeholder="e.g. 10"
                      className="rpg-input"
                      value={form.reps}
                      onChange={handleFieldChange}
                    />
                  </div>
                  <div className="rpg-field">
                    <label htmlFor="weight">Weight (kg)</label>
                    <input
                      id="weight"
                      name="weight"
                      type="number"
                      step="0.5"
                      min={0}
                      placeholder="e.g. 50"
                      className="rpg-input"
                      value={form.weight}
                      onChange={handleFieldChange}
                    />
                  </div>
                </div>
              </>
            )}

            {hasField('title') && (
              <div className="rpg-field">
                <label htmlFor="title">Activity Name</label>
                <input
                  id="title"
                  name="title"
                  type="text"
                  placeholder="e.g. Swimming, Jump Rope, Climbing"
                  className="rpg-input"
                  value={form.title}
                  onChange={handleFieldChange}
                  maxLength={100}
                />
              </div>
            )}

            <div className="rpg-field">
              <label htmlFor="notes">Notes (optional)</label>
              <textarea
                id="notes"
                name="notes"
                rows={2}
                placeholder="How did the session feel?"
                className="rpg-textarea"
                value={form.notes}
                onChange={handleFieldChange}
                maxLength={500}
              />
            </div>

            <button
              type="submit"
              className="rpg-btn rpg-btn-primary rpg-btn-full"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? 'Saving...'
                : editingId
                  ? 'Save Changes & Recalculate'
                  : 'Complete Activity & Claim XP'}
            </button>
          </form>
        </section>

        {/* Activity History & Filters */}
        <section className="rpg-card" aria-label="Activity History">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaFilter /> Activity History
            </h2>
            <span className="rpg-badge muted">
              {activities.length} of {totalCount} logged
            </span>
          </div>

          <div className="rpg-form-row" style={{ marginBottom: '1rem' }}>
            <div className="rpg-field">
              <label htmlFor="filter-type">Type</label>
              <select
                id="filter-type"
                className="rpg-select"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="">All types</option>
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="rpg-field">
              <label htmlFor="filter-start">From</label>
              <input
                id="filter-start"
                type="date"
                className="rpg-input"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
              />
            </div>
            <div className="rpg-field">
              <label htmlFor="filter-end">To</label>
              <input
                id="filter-end"
                type="date"
                className="rpg-input"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
              />
            </div>
          </div>

          {(filterType || filterStartDate || filterEndDate) && (
            <button
              type="button"
              className="rpg-btn rpg-btn-ghost rpg-btn-sm"
              style={{ marginBottom: '0.85rem' }}
              onClick={() => {
                setFilterType('');
                setFilterStartDate('');
                setFilterEndDate('');
              }}
            >
              Clear Filters
            </button>
          )}

          {isLoading ? (
            <LoadingState message="Loading activity log..." />
          ) : error ? (
            <ErrorState message={error} onRetry={() => loadActivitiesPage(1, { append: false })} />
          ) : activities.length === 0 ? (
            <EmptyState
              title="No activities recorded yet"
              description="Log your first workout on the left to start earning XP, coins, and quest progress."
            />
          ) : (
            <>
              <div className="rpg-list">
                {activities.map((item) => {
                  const meta = getActivityMeta(item.type);
                  return (
                    <div key={item._id} className="rpg-list-item">
                      <div className="rpg-item-main">
                        <div className="rpg-item-icon">{meta.icon}</div>
                        <div style={{ minWidth: 0 }}>
                          <div className="rpg-item-title">
                            {item.title || meta.label}
                          </div>
                          <div className="rpg-item-meta">
                            {formatActivityDate(item.date)} &middot; {item.duration} min
                            {item.distance > 0 ? ` · ${item.distance} km` : ''}
                            {item.steps > 0 ? ` · ${item.steps} steps` : ''}
                            {item.sets > 0 ? ` · ${item.sets}x${item.reps || 0}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="rpg-item-actions">
                        <span className="rpg-badge purple"><FaBolt /> +{item.xpEarned}</span>
                        <span className="rpg-badge gold"><FaCoins /> +{item.coinsEarned}</span>
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                          aria-label={`View ${item.title || meta.label}`}
                          onClick={() => setDetailActivity(item)}
                        >
                          <FaEye />
                        </button>
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                          aria-label={`Edit ${item.title || meta.label}`}
                          onClick={() => startEdit(item)}
                        >
                          <FaEdit />
                        </button>
                        <button
                          type="button"
                          className="rpg-btn rpg-btn-ghost rpg-btn-sm"
                          aria-label={`Delete ${item.title || meta.label}`}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasMore && (
                <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="rpg-btn rpg-btn-secondary"
                    onClick={handleLoadMore}
                    disabled={isLoadingMore}
                  >
                    {isLoadingMore ? 'Loading more...' : 'Load More'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Activity Details Modal */}
      {detailActivity && (
        <div className="rpg-modal-backdrop" role="dialog" aria-modal="true">
          <div className="rpg-modal">
            <h3 className="rpg-modal-title">
              {detailActivity.title || getActivityMeta(detailActivity.type).label}
            </h3>
            <p className="rpg-modal-text" style={{ marginBottom: '0.75rem' }}>
              {formatActivityDate(detailActivity.date)} &middot; {getActivityMeta(detailActivity.type).label}
            </p>
            <div className="rpg-list" style={{ marginBottom: '1.25rem' }}>
              <div className="rpg-list-item"><span>Duration</span><strong>{detailActivity.duration} min</strong></div>
              {detailActivity.distance > 0 && (
                <div className="rpg-list-item"><span>Distance</span><strong>{detailActivity.distance} km</strong></div>
              )}
              {detailActivity.steps > 0 && (
                <div className="rpg-list-item"><span>Steps</span><strong>{detailActivity.steps}</strong></div>
              )}
              {detailActivity.exerciseName && (
                <div className="rpg-list-item"><span>Exercise</span><strong>{detailActivity.exerciseName}</strong></div>
              )}
              {(detailActivity.sets > 0 || detailActivity.reps > 0) && (
                <div className="rpg-list-item">
                  <span>Volume</span>
                  <strong>{detailActivity.sets} sets &times; {detailActivity.reps} reps {detailActivity.weight > 0 ? `@ ${detailActivity.weight} kg` : ''}</strong>
                </div>
              )}
              <div className="rpg-list-item">
                <span>Rewards Earned</span>
                <strong>+{detailActivity.xpEarned} XP / +{detailActivity.coinsEarned} Coins</strong>
              </div>
              {detailActivity.notes && (
                <div className="rpg-list-item"><span>Notes</span><span>{detailActivity.notes}</span></div>
              )}
            </div>
            <div className="rpg-modal-actions">
              <button type="button" className="rpg-btn rpg-btn-primary" onClick={() => setDetailActivity(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Activity?"
        message="Deleting this activity will reverse the XP, coins, attribute gains, and quest/boss progress earned from it."
        confirmLabel="Delete Activity"
        isDanger
        isBusy={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <RewardModal rewardInfo={rewardInfo} onClose={() => setRewardInfo(null)} />
    </div>
  );
}
