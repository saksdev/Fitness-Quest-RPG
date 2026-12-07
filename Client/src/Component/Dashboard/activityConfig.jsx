import React from 'react';
import {
  FaWalking,
  FaRunning,
  FaBicycle,
  FaDumbbell,
  FaSpa,
  FaFire,
  FaStar,
} from 'react-icons/fa';

export const ACTIVITY_TYPES = [
  {
    value: 'walking',
    label: 'Walking',
    icon: <FaWalking />,
    fields: ['duration', 'distance', 'steps'],
  },
  {
    value: 'running',
    label: 'Running',
    icon: <FaRunning />,
    fields: ['duration', 'distance'],
  },
  {
    value: 'cycling',
    label: 'Cycling',
    icon: <FaBicycle />,
    fields: ['duration', 'distance'],
  },
  {
    value: 'strength',
    label: 'Strength',
    icon: <FaDumbbell />,
    fields: ['duration', 'exerciseName', 'sets', 'reps', 'weight'],
  },
  {
    value: 'yoga',
    label: 'Yoga',
    icon: <FaSpa />,
    fields: ['duration'],
  },
  {
    value: 'hiit',
    label: 'HIIT',
    icon: <FaFire />,
    fields: ['duration'],
  },
  {
    value: 'other',
    label: 'Other',
    icon: <FaStar />,
    fields: ['duration', 'title'],
  },
];

export function getActivityMeta(type) {
  return ACTIVITY_TYPES.find((t) => t.value === type) || ACTIVITY_TYPES[6];
}

export function formatActivityDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

export function toDateInputValue(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${safe.getFullYear()}-${pad2(safe.getMonth() + 1)}-${pad2(safe.getDate())}`;
}

export function localDateInputToIso(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!match) return new Date().toISOString();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Local noon prevents timezone-offset day shifts around midnight
  const localNoon = new Date(year, month - 1, day, 12, 0, 0, 0);
  return localNoon.toISOString();
}
