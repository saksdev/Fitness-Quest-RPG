import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import toast from 'react-hot-toast';

import Sidebar from '../Component/Dashboard/Sidebar';
import Navbar from '../Component/Dashboard/Navbar';
import DashboardHome from '../Component/Dashboard/DashboardHome';
import Activities from '../Component/Dashboard/Activities';
import Setting from '../Component/Dashboard/Setting';
import AdminIntegrations from '../Component/Dashboard/AdminIntegrations';
import Quests from '../Component/Dashboard/Quests';
import Hero from '../Component/Dashboard/Hero';
import AiCompanion from '../Component/Dashboard/AiCompanion';
import SupportChat from '../Component/Dashboard/SupportChat';
import { toDateInputValue, localDateInputToIso } from '../Component/Dashboard/activityConfig';
import * as api from '../api';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('cropperjs', () => ({
  default: class MockCropper {
    getCroppedCanvas() {
      return {
        toBlob: (cb) => cb(new Blob(['img'], { type: 'image/jpeg' })),
      };
    }
    destroy() {}
  },
}));

// Mock react-chartjs-2 components so jsdom renders cleanly without HTML5 canvas 2D context
vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }) => <div data-testid="bar-chart">{JSON.stringify(data.labels)}</div>,
  Doughnut: ({ data }) => <div data-testid="doughnut-chart">{JSON.stringify(data.labels)}</div>,
  Radar: ({ data }) => <div data-testid="radar-chart">{JSON.stringify(data.labels)}</div>,
  Line: ({ data }) => <div data-testid="line-chart">{JSON.stringify(data.labels)}</div>,
}));

vi.mock('../api', () => ({
  getDashboardSummary: vi.fn(),
  getFitbitStatus: vi.fn(),
  getFitbitData: vi.fn(),
  getFitbitConnectUrl: vi.fn(() => '/api/dashboard/connect-fitbit'),
  listIntegrations: vi.fn(),
  getIntegrationConnectUrl: vi.fn(() => '/api/integrations/google_health/connect'),
  triggerIntegrationSync: vi.fn(),
  getIntegrationSyncHistory: vi.fn(),
  disconnectIntegration: vi.fn(),
  listActivities: vi.fn(),
  createActivity: vi.fn(),
  updateActivity: vi.fn(),
  deleteActivity: vi.fn(),
  getQuests: vi.fn(),
  claimQuestReward: vi.fn(),
  getCurrentBoss: vi.fn(),
  claimBossReward: vi.fn(),
  getHeroProfile: vi.fn(),
  getAiInsights: vi.fn(),
  getProfile: vi.fn(),
  updateSettings: vi.fn(),
  changePassword: vi.fn(),
  uploadProfilePicture: vi.fn(),
  disconnectFitbit: vi.fn(),
  listSupportTickets: vi.fn(),
  createSupportTicket: vi.fn(),
  getSupportTicket: vi.fn(),
  sendSupportMessage: vi.fn(),
  adminListSupportTickets: vi.fn(),
  adminGetSupportTicket: vi.fn(),
  adminReplySupportTicket: vi.fn(),
  adminUpdateSupportStatus: vi.fn(),
  getAdminConfig: vi.fn(),
  updateAdminConfigSection: vi.fn(),
  clearAdminConfigSection: vi.fn(),
}));

const mockSummary = {
  hero: {
    name: 'Aria',
    username: 'aria_fit',
    level: 3,
    title: 'Apprentice Strider',
    XP: 350,
    xpIntoLevel: 50,
    xpRequiredForNext: 300,
    progressPercent: 17,
    coins: 120,
    streak: 4,
  },
  today: {
    date: '2026-12-06',
    activitiesCount: 1,
    minutes: 30,
    xpEarned: 45,
    dailyGoalMinutes: 30,
    dailyGoalProgress: 100,
    goalCompleted: true,
  },
  weekly: {
    weekKey: '2026-W49',
    activitiesCount: 3,
    minutes: 95,
    distance: 6.5,
    xpEarned: 135,
  },
  dailyQuests: [
    {
      questId: 'daily_walk_20',
      periodKey: '2026-12-06',
      title: 'Brisk Wanderer',
      description: 'Walk for at least 20 minutes today.',
      progress: 20,
      target: 20,
      unit: 'min',
      xpReward: 25,
      coinReward: 10,
      completed: true,
      claimed: false,
    },
  ],
  boss: {
    weekKey: '2026-W49',
    bossName: 'Sloth Titan',
    bossTitle: 'Guardian of Idle Days',
    maxHp: 250,
    damageDealt: 135,
    defeated: false,
    rewardClaimed: false,
    xpReward: 120,
    coinReward: 50,
  },
  recentActivities: [
    {
      _id: 'act-1',
      type: 'walking',
      title: 'Morning Walk',
      duration: 30,
      distance: 2.5,
      xpEarned: 43,
      coinsEarned: 15,
      date: '2026-12-06T10:00:00Z',
    },
  ],
  charts: {
    weeklyDuration: [
      { day: 'Mon', minutes: 30 },
      { day: 'Tue', minutes: 0 },
      { day: 'Wed', minutes: 35 },
      { day: 'Thu', minutes: 0 },
      { day: 'Fri', minutes: 30 },
      { day: 'Sat', minutes: 0 },
      { day: 'Sun', minutes: 0 },
    ],
    activityDistribution: [
      { type: 'walking', minutes: 60 },
      { type: 'strength', minutes: 35 },
    ],
    heatmap: Array.from({ length: 84 }, (_, idx) => ({
      date: new Date(Date.UTC(2026, 8, 1 + idx)).toISOString().slice(0, 10),
      minutes: idx % 3 === 0 ? 30 : 0,
      count: idx % 3 === 0 ? 1 : 0,
    })),
  },
};

describe('Fitness Quest RPG Dashboard Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    api.listIntegrations.mockResolvedValue({ data: { providers: [] } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Sidebar navigation links', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Sidebar handleLogout={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Activities')).toBeInTheDocument();
    expect(screen.getByText('Quests')).toBeInTheDocument();
    expect(screen.getByText('AI Companion')).toBeInTheDocument();
    expect(screen.getByText('Hero')).toBeInTheDocument();
    expect(screen.getByText('Support')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('renders DashboardHome KPIs, charts, quests, and boss', async () => {
    api.getDashboardSummary.mockResolvedValueOnce({ data: mockSummary });
    api.getFitbitStatus.mockResolvedValueOnce({ data: { isConnected: false } });

    render(
      <MemoryRouter>
        <DashboardHome />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Aria/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Lv 3')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Brisk Wanderer')).toBeInTheDocument();
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('doughnut-chart')).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: /activity heatmap/i })).toBeInTheDocument();
  });

  it('handles dynamic Activity form fields, reward modal on create, and delete confirmation', async () => {
    api.listActivities.mockResolvedValue({ data: { activities: mockSummary.recentActivities } });
    api.createActivity.mockResolvedValueOnce({
      data: {
        activity: { _id: 'act-2', type: 'strength', duration: 40, xpEarned: 64, coinsEarned: 22 },
        rewards: {
          xpEarned: 64,
          coinsEarned: 22,
          attributeGains: { strength: 2, agility: 0, endurance: 0, vitality: 1 },
          leveledUp: false,
        },
        newlyUnlockedAchievements: [],
      },
    });
    api.deleteActivity.mockResolvedValueOnce({ data: { success: true } });

    render(
      <MemoryRouter>
        <Activities onProgressionChange={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Morning Walk')).toBeInTheDocument();
    });

    // Walking shows Steps & Distance
    expect(screen.getByLabelText(/Steps \(optional\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Distance \(km\)/i)).toBeInTheDocument();

    // Switch to Strength -> shows Exercise Name, Sets, Reps, Weight; hides Steps
    fireEvent.click(screen.getByRole('button', { name: /Strength/i }));
    expect(screen.getByLabelText(/Exercise Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Sets/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Steps \(optional\)/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Exercise Name/i), { target: { value: 'Squats' } });
    fireEvent.change(screen.getByLabelText(/Sets/i), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/Reps/i), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /Complete Activity & Claim XP/i }));

    await waitFor(() => {
      expect(screen.getByText(/Activity completed!/i)).toBeInTheDocument();
    });
    expect(screen.getByText('+64 XP')).toBeInTheDocument();
    expect(screen.getByText('+22 Coins')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue Adventure/i }));

    // Delete confirmation flow
    fireEvent.click(screen.getByRole('button', { name: /Delete Morning Walk/i }));
    expect(screen.getByText(/Delete Activity\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Delete Activity$/i }));

    await waitFor(() => {
      expect(api.deleteActivity).toHaveBeenCalledWith('act-1');
    });
  });

  it('renders Quests and claims completed quest reward', async () => {
    api.getQuests.mockResolvedValue({
      data: {
        dayKey: '2026-12-06',
        weekKey: '2026-W49',
        daily: mockSummary.dailyQuests,
        weekly: [],
      },
    });
    api.getCurrentBoss.mockResolvedValue({ data: { boss: mockSummary.boss } });
    api.claimQuestReward.mockResolvedValueOnce({
      data: {
        quest: { ...mockSummary.dailyQuests[0], claimed: true },
        rewards: { xpEarned: 25, coinsEarned: 10, leveledUp: false },
      },
    });

    render(
      <MemoryRouter>
        <Quests onProgressionChange={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Brisk Wanderer')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Claim Reward/i }));
    await waitFor(() => {
      expect(api.claimQuestReward).toHaveBeenCalledWith('daily_walk_20', '2026-12-06');
      expect(screen.getByText(/Quest Completed: Brisk Wanderer/i)).toBeInTheDocument();
    });
  });

  it('renders Hero profile, attributes radar chart, and achievements', async () => {
    api.getHeroProfile.mockResolvedValueOnce({
      data: {
        hero: {
          ...mockSummary.hero,
          attributes: { strength: 14, agility: 12, endurance: 16, vitality: 13 },
          achievements: [
            { id: 'first_step', title: 'First Step', description: 'Record first workout', unlocked: true },
          ],
          totals: { activities: 5, minutes: 150, distance: 12, bossesDefeated: 1 },
        },
      },
    });

    render(
      <MemoryRouter>
        <Hero />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('radar-chart')).toBeInTheDocument();
    });
    expect(screen.getByText('First Step')).toBeInTheDocument();
    expect(screen.getByText('Unlocked')).toBeInTheDocument();
  });

  it('renders AI Companion summary, insights, suggestions, and empty history state', async () => {
    api.getAiInsights.mockResolvedValueOnce({
      data: {
        stats: {
          user: { name: 'Aria', level: 3, dailyGoalMinutes: 30 },
          currentWeekKey: '2026-W49',
          totalAllTimeActivities: 0,
          currentWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0 },
          previousWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0 },
        },
        summary: 'You have not recorded any fitness activities yet.',
        insights: [],
        suggestions: [],
        source: 'fallback',
        cached: false,
      },
    });

    render(
      <MemoryRouter>
        <AiCompanion />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Your AI Companion is ready when you are/i)).toBeInTheDocument();
    });
  });

  it('allows user to create and send messages in SupportChat and admin to reply', async () => {
    const sampleTicket = {
      _id: 't-1',
      userName: 'Aria',
      username: 'aria_fit',
      subject: 'Question about quests',
      status: 'open',
      unreadByAdmin: true,
      unreadByUser: false,
      lastMessageAt: '2026-12-06T11:00:00Z',
      messages: [
        {
          _id: 'm-1',
          senderRole: 'user',
          senderName: 'Aria',
          body: 'When do daily quests reset?',
          createdAt: '2026-12-06T11:00:00Z',
        },
      ],
    };

    api.listSupportTickets.mockResolvedValueOnce({ data: { tickets: [], unreadCount: 0 } });
    api.createSupportTicket.mockResolvedValueOnce({ data: { ticket: sampleTicket } });

    const { unmount } = render(
      <MemoryRouter>
        <SupportChat userData={{ role: 'user', name: 'Aria' }} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No support chats yet/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /New Support Chat/i }));
    fireEvent.change(screen.getByLabelText(/Subject \*/i), { target: { value: 'Question about quests' } });
    fireEvent.change(screen.getByLabelText(/Message \*/i), { target: { value: 'When do daily quests reset?' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

    await waitFor(() => {
      expect(screen.getByText('When do daily quests reset?')).toBeInTheDocument();
    });

    unmount();

    // Admin inbox reply flow
    api.adminListSupportTickets.mockResolvedValueOnce({
      data: { tickets: [sampleTicket], unreadCount: 1 },
    });
    api.adminReplySupportTicket.mockResolvedValueOnce({
      data: {
        ticket: {
          ...sampleTicket,
          status: 'answered',
          messages: [
            ...sampleTicket.messages,
            {
              _id: 'm-2',
              senderRole: 'admin',
              senderName: 'Admin (Team)',
              body: 'Daily quests reset at 00:00 UTC!',
              createdAt: '2026-12-06T11:05:00Z',
            },
          ],
        },
      },
    });

    render(
      <MemoryRouter>
        <SupportChat userData={{ role: 'admin', name: 'Admin' }} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Team Support Inbox')).toBeInTheDocument();
      expect(screen.getByText('When do daily quests reset?')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Write an admin reply/i), {
      target: { value: 'Daily quests reset at 00:00 UTC!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText('Daily quests reset at 00:00 UTC!')).toBeInTheDocument();
    });
  });

  it('navigates from DashboardHome and AiCompanion empty states using React Router without full-page reload', async () => {
    const emptySummary = {
      ...mockSummary,
      weekly: { weekKey: '2026-W49', activitiesCount: 0, minutes: 0, distance: 0, xpEarned: 0 },
    };
    api.getDashboardSummary.mockResolvedValue({ data: emptySummary });
    api.getFitbitStatus.mockResolvedValue({ data: { isConnected: false } });
    api.getAiInsights.mockResolvedValue({
      data: {
        stats: {
          user: { name: 'Aria', level: 3, dailyGoalMinutes: 30 },
          currentWeekKey: '2026-W49',
          totalAllTimeActivities: 0,
          currentWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0 },
          previousWeek: { activitiesCount: 0, totalMinutes: 0, totalDistance: 0, activeDaysCount: 0 },
        },
        summary: 'Empty',
        insights: [],
        suggestions: [],
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardHome />} />
          <Route path="/dashboard/activities" element={<div>Activities Target Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Log Activity/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Log Activity/i }));
    expect(screen.getByText('Activities Target Page')).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={['/dashboard/ai-companion']}>
        <Routes>
          <Route path="/dashboard/ai-companion" element={<AiCompanion />} />
          <Route path="/dashboard/activities" element={<div>Activities From AI</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Record First Activity/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Record First Activity/i }));
    expect(screen.getByText('Activities From AI')).toBeInTheDocument();
  });

  it('formats local dates without midnight UTC shift and paginates Activities with deduplication & filter reset', async () => {
    const localLateNight = new Date(2026, 11, 6, 23, 55, 0);
    expect(toDateInputValue(localLateNight)).toBe('2026-12-06');
    const localNoonIso = localDateInputToIso('2026-12-06');
    expect(toDateInputValue(localNoonIso)).toBe('2026-12-06');

    const page1Items = Array.from({ length: 10 }, (_, idx) => ({
      _id: `a-${idx + 1}`,
      type: 'walking',
      title: `Walk ${idx + 1}`,
      duration: 20,
      distance: 1.5,
      xpEarned: 28,
      coinsEarned: 10,
      date: '2026-12-06T12:00:00Z',
    }));

    api.listActivities
      .mockResolvedValueOnce({
        data: { activities: page1Items, pagination: { total: 12, page: 1, limit: 10, pages: 2 } },
      })
      .mockResolvedValueOnce({
        data: {
          // Include duplicate a-10 to verify deduplication alongside a-11, a-12
          activities: [
            page1Items[9],
            { _id: 'a-11', type: 'running', title: 'Run 11', duration: 25, xpEarned: 40, coinsEarned: 14, date: '2026-12-05T12:00:00Z' },
            { _id: 'a-12', type: 'yoga', title: 'Yoga 12', duration: 30, xpEarned: 33, coinsEarned: 12, date: '2026-12-04T12:00:00Z' },
          ],
          pagination: { total: 12, page: 2, limit: 10, pages: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          activities: [
            { _id: 'a-11', type: 'running', title: 'Run 11', duration: 25, xpEarned: 40, coinsEarned: 14, date: '2026-12-05T12:00:00Z' },
          ],
          pagination: { total: 1, page: 1, limit: 10, pages: 1 },
        },
      });

    render(
      <MemoryRouter>
        <Activities onProgressionChange={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Walk 1')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Load More/i })).toBeInTheDocument();
    });
    expect(api.listActivities).toHaveBeenCalledWith({ page: 1, limit: 10 });

    fireEvent.click(screen.getByRole('button', { name: /Load More/i }));
    await waitFor(() => {
      expect(screen.getByText('Run 11')).toBeInTheDocument();
      expect(screen.getByText('Yoga 12')).toBeInTheDocument();
    });
    expect(api.listActivities).toHaveBeenCalledWith({ page: 2, limit: 10 });
    expect(screen.getAllByText('Walk 10')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Load More/i })).not.toBeInTheDocument();

    // Changing filter resets pagination to page 1
    fireEvent.change(screen.getByLabelText(/^Type$/i), { target: { value: 'running' } });
    await waitFor(() => {
      expect(api.listActivities).toHaveBeenLastCalledWith({ page: 1, limit: 10, type: 'running' });
    });
  });

  it('handles Fitbit OAuth callback toasts and connected vs disconnected states on DashboardHome', async () => {
    api.getDashboardSummary.mockResolvedValue({ data: mockSummary });
    api.getFitbitStatus.mockResolvedValueOnce({ data: { isConnected: true } });
    api.getFitbitData.mockResolvedValueOnce({
      data: {
        'activities-steps': [
          { dateTime: '2026-12-05', value: '4200' },
          { dateTime: '2026-12-06', value: '6800' },
        ],
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/dashboard?fitbit_connection=success']}>
        <DashboardHome />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Fitbit connected successfully!');
      expect(screen.getByText(/11,000 steps/i)).toBeInTheDocument();
      expect(screen.getByText(/Latest \(2026-12-06\): 6,800/i)).toBeInTheDocument();
    });
    unmount();

    // Failed callback & disconnected state
    api.getFitbitStatus.mockResolvedValueOnce({ data: { isConnected: false } });
    api.listIntegrations.mockResolvedValueOnce({
      data: { providers: [{ provider: 'google_health', available: true, configured: true, connection: { status: 'disconnected' } }] },
    });
    render(
      <MemoryRouter initialEntries={['/dashboard?fitbit_connection=failed&error=access_denied']}>
        <DashboardHome />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Fitbit connection failed: access_denied');
      expect(screen.getByRole('link', { name: /Connect Google Health/i })).toBeInTheDocument();
    });
  });

  it('validates and submits password change and cleans up avatar object URLs in Setting', async () => {
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    let urlCounter = 0;
    URL.createObjectURL = vi.fn(() => `blob:avatar-${++urlCounter}`);
    URL.revokeObjectURL = vi.fn();

    try {
      api.getProfile.mockResolvedValueOnce({
        data: { name: 'Aria', twitterUrl: '', bio: 'Runner', dailyGoalMinutes: 30, profilePicture: '' },
      });
      api.getFitbitStatus.mockResolvedValueOnce({ data: { isConnected: false } });
      api.changePassword.mockResolvedValueOnce({ data: { message: 'Password updated successfully' } });

      const { unmount, container } = render(
        <MemoryRouter>
          <Setting onUserUpdated={vi.fn()} />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByLabelText(/^Current Password$/i)).toBeInTheDocument();
      });

      // Validation: mismatch passwords
      fireEvent.change(screen.getByLabelText(/^Current Password$/i), { target: { value: 'OldPass123' } });
      fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'NewPass123' } });
      fireEvent.change(screen.getByLabelText(/^Confirm New Password$/i), { target: { value: 'Different123' } });
      fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
      expect(screen.getByText(/Passwords do not match\./i)).toBeInTheDocument();
      expect(api.changePassword).not.toHaveBeenCalled();

      // Valid submission clears password inputs
      fireEvent.change(screen.getByLabelText(/^Confirm New Password$/i), { target: { value: 'NewPass123' } });
      fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

      await waitFor(() => {
        expect(api.changePassword).toHaveBeenCalledWith({
          currentPassword: 'OldPass123',
          newPassword: 'NewPass123',
          confirmPassword: 'NewPass123',
        });
      });
      expect(screen.getByLabelText(/^Current Password$/i)).toHaveValue('');
      expect(screen.getByLabelText(/^New Password$/i)).toHaveValue('');

      // Avatar cropper creates object URL and revokes on unmount
      const fileInput = container.querySelector('input[type="file"]');
      const mockFile = new File(['hello'], 'avatar.png', { type: 'image/png' });
      const origFileReader = global.FileReader;
      global.FileReader = class {
        readAsDataURL() {
          this.onload({ target: { result: 'data:image/png;base64,abc' } });
        }
      };
      fireEvent.change(fileInput, { target: { files: [mockFile] } });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Crop & Apply/i })).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole('button', { name: /Crop & Apply/i }));
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);

      unmount();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:avatar-1');
      global.FileReader = origFileReader;
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('pauses SupportChat polling when hidden, shows thread-switch loading, and updates Navbar unread indicator', async () => {
    const t1 = {
      _id: 't-1',
      userName: 'Aria',
      username: 'aria_fit',
      subject: 'Thread One',
      status: 'open',
      unreadByUser: false,
      lastMessageAt: '2026-12-06T10:00:00Z',
      messages: [{ _id: 'm1', senderRole: 'user', senderName: 'Aria', body: 'First msg', createdAt: '2026-12-06T10:00:00Z' }],
    };
    const t2 = {
      _id: 't-2',
      userName: 'Aria',
      username: 'aria_fit',
      subject: 'Thread Two',
      status: 'answered',
      unreadByUser: true,
      lastMessageAt: '2026-12-06T11:00:00Z',
      messages: [{ _id: 'm2', senderRole: 'admin', senderName: 'Admin (Team)', body: 'Admin reply here', createdAt: '2026-12-06T11:00:00Z' }],
    };

    const onUnreadCountChange = vi.fn();
    api.listSupportTickets.mockResolvedValue({ data: { tickets: [t1, t2], unreadCount: 1 } });

    let resolveThread2;
    api.getSupportTicket.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveThread2 = () => resolve({ data: { ticket: { ...t2, unreadByUser: false } } });
        })
    );

    const { unmount } = render(
      <MemoryRouter>
        <SupportChat userData={{ role: 'user', name: 'Aria' }} onUnreadCountChange={onUnreadCountChange} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('First msg')).toBeInTheDocument();
    });
    expect(onUnreadCountChange).toHaveBeenCalledWith(1);

    // Switch to Thread Two -> shows loading indicator & hides Thread One's message
    fireEvent.click(screen.getByRole('button', { name: /Thread Two/i }));
    expect(screen.getByText(/Loading conversation\.\.\./i)).toBeInTheDocument();
    expect(screen.queryByText('First msg')).not.toBeInTheDocument();

    resolveThread2();
    await waitFor(() => {
      expect(screen.getByText('Admin reply here')).toBeInTheDocument();
    });
    expect(onUnreadCountChange).toHaveBeenCalledWith(0);
    unmount();

    // Verify visibilitychange pauses polling when hidden and resumes when visible
    vi.useFakeTimers();
    api.listSupportTickets.mockClear();
    api.listSupportTickets.mockResolvedValue({ data: { tickets: [t1], unreadCount: 0 } });

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    render(
      <MemoryRouter>
        <SupportChat userData={{ role: 'user', name: 'Aria' }} />
      </MemoryRouter>
    );
    await act(async () => {
      await Promise.resolve();
    });
    const initialCalls = api.listSupportTickets.mock.calls.length;

    await act(async () => {
      vi.advanceTimersByTime(16000);
    });
    expect(api.listSupportTickets).toHaveBeenCalledTimes(initialCalls);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(api.listSupportTickets.mock.calls.length).toBeGreaterThan(initialCalls);
    vi.useRealTimers();

    // Navbar renders unread support indicator when unreadSupportCount > 0
    render(
      <MemoryRouter>
        <Navbar userData={{ name: 'Aria', level: 3, XP: 350, coins: 120 }} handleLogout={vi.fn()} unreadSupportCount={2} />
      </MemoryRouter>
    );
    expect(screen.getByLabelText('Unread support messages')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /User menu/i }));
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('displays Sidebar unread badge, Navbar active section title, and SupportChat mobile back control', async () => {
    const t1 = {
      _id: 't-10',
      userName: 'Aria',
      username: 'aria_fit',
      subject: 'Badge Sync Thread',
      status: 'answered',
      unreadByUser: true,
      lastMessageAt: '2026-12-06T12:00:00Z',
      messages: [{ _id: 'm10', senderRole: 'admin', senderName: 'Admin', body: 'Hello!', createdAt: '2026-12-06T12:00:00Z' }],
    };
    api.listSupportTickets.mockResolvedValueOnce({ data: { tickets: [t1], unreadCount: 1 } });
    api.getSupportTicket.mockResolvedValueOnce({ data: { ticket: { ...t1, unreadByUser: false } } });

    render(
      <MemoryRouter initialEntries={['/dashboard/quests']}>
        <Sidebar handleLogout={vi.fn()} unreadSupportCount={3} />
        <Navbar userData={{ name: 'Aria', level: 3, XP: 350, coins: 120 }} handleLogout={vi.fn()} />
        <SupportChat userData={{ role: 'user', name: 'Aria' }} />
      </MemoryRouter>
    );

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Quests & Raid')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('Badge Sync Thread').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /Badge Sync Thread/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Back to conversations/i })).toBeInTheDocument();
    });
  });

  it('renders Google Health integration controls, upcoming providers, and triggers sync/disconnect in Setting', async () => {
    api.getProfile.mockResolvedValueOnce({
      data: { name: 'Aria', twitterUrl: '', bio: 'Runner', dailyGoalMinutes: 30, profilePicture: '' },
    });
    api.getFitbitStatus.mockResolvedValueOnce({ data: { isConnected: true, deprecated: true } });
    api.listIntegrations.mockResolvedValue({
      data: {
        providers: [
          {
            provider: 'google_health',
            name: 'Google Health',
            available: true,
            configured: true,
            connection: {
              status: 'connected',
              grantedScopes: ['https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly'],
              missingScopes: [],
              lastSyncedAt: '2026-12-07T03:00:00Z',
              lastSyncStatus: 'completed',
            },
            recentSyncs: [{ id: 's1', syncType: 'initial', status: 'completed', recordsFetched: 12 }],
          },
          {
            provider: 'strava',
            name: 'Strava',
            description: 'Outdoor runs and rides',
            available: false,
            requiresNativeBridge: false,
            connection: { status: 'disconnected' },
          },
        ],
      },
    });
    api.triggerIntegrationSync.mockResolvedValueOnce({ data: { recordsFetched: 4 } });
    api.disconnectIntegration.mockResolvedValueOnce({ data: { success: true } });

    render(
      <MemoryRouter>
        <Setting onUserUpdated={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Connected Health Platforms')).toBeInTheDocument();
      expect(screen.getByText('Google Health')).toBeInTheDocument();
      expect(screen.getByText('Strava')).toBeInTheDocument();
      expect(screen.getByText(/Legacy Fitbit Integration \(Retired\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sync Now/i }));
    await waitFor(() => {
      expect(api.triggerIntegrationSync).toHaveBeenCalledWith('google_health');
    });

    fireEvent.click(screen.getByRole('button', { name: /^Disconnect$/i }));
    await waitFor(() => {
      expect(api.disconnectIntegration).toHaveBeenCalledWith('google_health');
    });
  });

  it('shows Admin Keys only to admin users and saves encrypted config sections', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <Sidebar handleLogout={vi.fn()} userData={{ role: 'user', name: 'Aria' }} />
      </MemoryRouter>
    );
    expect(screen.queryByText('Admin Keys')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <Sidebar handleLogout={vi.fn()} userData={{ role: 'admin', name: 'Admin' }} />
      </MemoryRouter>
    );
    expect(screen.getByText('Admin Keys')).toBeInTheDocument();

    render(
      <MemoryRouter>
        <AdminIntegrations userData={{ role: 'user', name: 'Aria' }} />
      </MemoryRouter>
    );
    expect(screen.getByText('Admin Access Required')).toBeInTheDocument();

    const mockConfig = {
      encryptionConfigured: true,
      sections: {
        googleHealth: {
          label: 'Google Health API',
          configured: false,
          source: 'unset',
          fields: {
            clientId: { value: '', source: 'unset' },
            clientSecret: { isSet: false, masked: '', source: 'unset' },
            redirectUri: { value: 'http://localhost:5000/api/integrations/google_health/callback', source: 'unset' },
            webhookToken: { isSet: false, masked: '', source: 'unset' },
          },
        },
        gemini: {
          label: 'Gemini AI Companion',
          configured: false,
          source: 'unset',
          fields: {
            apiKey: { isSet: false, masked: '', source: 'unset' },
            model: { value: 'gemini-2.0-flash', source: 'unset' },
          },
        },
        cloudinary: {
          label: 'Cloudinary Media Upload',
          configured: false,
          source: 'unset',
          fields: {
            cloudName: { value: '', source: 'unset' },
            apiKey: { value: '', source: 'unset' },
            apiSecret: { isSet: false, masked: '', source: 'unset' },
          },
        },
        gmail: {
          label: 'Gmail OAuth2 (Password Reset Emails)',
          configured: false,
          source: 'unset',
          fields: {
            user: { value: '', source: 'unset' },
            clientId: { value: '', source: 'unset' },
            clientSecret: { isSet: false, masked: '', source: 'unset' },
            refreshToken: { isSet: false, masked: '', source: 'unset' },
          },
        },
      },
    };

    api.getAdminConfig.mockResolvedValueOnce({ data: { config: mockConfig } });
    api.updateAdminConfigSection.mockResolvedValueOnce({
      data: {
        config: {
          ...mockConfig,
          sections: {
            ...mockConfig.sections,
            gemini: {
              ...mockConfig.sections.gemini,
              configured: true,
              source: 'dashboard',
              fields: {
                apiKey: { isSet: true, masked: '••••7890', source: 'dashboard' },
                model: { value: 'gemini-2.0-flash', source: 'dashboard' },
              },
            },
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <AdminIntegrations userData={{ role: 'admin', name: 'Admin' }} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Admin Integration Keys')).toBeInTheDocument();
      expect(screen.getByText('AES-256-GCM Encryption Ready')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Gemini API Key'), {
      target: { value: 'AIzaTestKey1234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Gemini/i }));

    await waitFor(() => {
      expect(api.updateAdminConfigSection).toHaveBeenCalledWith('gemini', {
        apiKey: 'AIzaTestKey1234567890',
        model: 'gemini-2.0-flash',
      });
    });
  });
});
