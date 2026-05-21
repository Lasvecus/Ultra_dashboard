import React, { useState, useEffect, FormEvent, DragEvent } from 'react';
import liff from '@line/liff';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

// --- 1. Interfaces ---
interface Goal {
  id: string;
  title: string;
  targetDate: string;
  category: string;
}

interface Milestone {
  id: string;
  goalId: string;
  title: string;
  description: string;
  period: string;
  status: 'Todo' | 'Doing' | 'Done';
}

interface WeeklyTracker {
  id: string;
  goalId: string;
  period: string;
  weekNumber: number;
  text: string;
  isCompleted: boolean;
}

interface LineProfile {
  userId: string;
  displayName: string;
  pictureUrl?: string;
  statusMessage?: string;
}

const MasterDashboardPlanner: React.FC = () => {
  // --- 2. LINE + Firebase States ---
  const [lineUser, setLineUser] = useState<LineProfile | null>(null);
  const [isLineLoading, setIsLineLoading] = useState(true);
  const [lineError, setLineError] = useState('');
  const [isFirebaseLoaded, setIsFirebaseLoaded] = useState(false);
  const [isSavingFirebase, setIsSavingFirebase] = useState(false);

  // --- 3. Main States ---
  const [goals, setGoals] = useState<Goal[]>([
    { id: 'g1', title: 'สอบ TOEIC ให้ได้ 900+', targetDate: '2026-09-26', category: 'Language' },
    { id: 'g2', title: 'ทำเกรด Thermodynamics II ให้ได้ B+', targetDate: '2026-06-30', category: 'Academic' },
    { id: 'g3', title: 'Intania Case Competition', targetDate: '2026-08-20', category: 'Competition' }
  ]);

  const [milestones, setMilestones] = useState<Milestone[]>([
    { id: 'm1', goalId: 'g1', title: 'สอบ Mock Test ครั้งแรก', description: 'วัดระดับเบื้องต้น', period: 'พฤษภาคม 2026', status: 'Done' },
    { id: 'm2', goalId: 'g1', title: 'ตะลุยโจทย์พาร์ท Reading', description: 'เน้นความเร็วในการอ่าน', period: 'มิถุนายน 2026', status: 'Doing' },
    { id: 'm3', goalId: 'g2', title: 'ทบทวน Phase Equilibrium', description: 'ทำโจทย์ท้ายบท 10 ข้อ', period: 'พฤษภาคม 2026', status: 'Doing' },
    { id: 'm4', goalId: 'g3', title: 'ฟอร์มทีมและวาง Framework', description: 'ใช้ MECE & SWOT', period: 'มิถุนายน 2026', status: 'Todo' }
  ]);

  const [weeklyTracks, setWeeklyTracks] = useState<WeeklyTracker[]>([
    { id: 'w1', goalId: 'g1', period: 'พฤษภาคม 2026', weekNumber: 1, text: 'ทบทวนข้อสอบ Reading', isCompleted: true },
    { id: 'w2', goalId: 'g1', period: 'พฤษภาคม 2026', weekNumber: 2, text: 'จำศัพท์ Business 100 คำ', isCompleted: false }
  ]);

  const [monthTags, setMonthTags] = useState<Record<string, string>>({
    'มิถุนายน 2026': '🔥 เดือนแห่งการสอบ'
  });

  // View & UI States
  const [currentView, setCurrentView] = useState<'dashboard' | 'roadmap' | 'portfolio'>('dashboard');
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [editingTagMonth, setEditingTagMonth] = useState<string | null>(null);

  // First Time Guide States
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [guideStep, setGuideStep] = useState(0);

  // Modal States
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [goalFormData, setGoalFormData] = useState<Goal | null>(null);
  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [milestoneFormData, setMilestoneFormData] = useState<Milestone | null>(null);

  const uniqueCategories = Array.from(new Set(goals.map(g => g.category)));

  const guideSteps = [
    {
      icon: '🎯',
      title: 'สร้างเป้าหมายหลัก',
      description: 'กด Create New Goal เพื่อสร้างเป้าหมายที่อยาก ultra smoothhhhhhhh วันที่ต้องการสำเร็จ และหมวดหมู่ของเป้าหมาย ;)',
      highlight: 'Dashboard'
    },
    {
      icon: '🗺️',
      title: 'วาง Roadmap รายเดือน',
      description: 'กดที่เป้าหมายเพื่อเข้าสู่ Roadmap แล้วเพิ่ม Task ในแต่ละเดือนตามแผนที่ต้องทำ',
      highlight: 'Roadmap'
    },
    {
      icon: '📊',
      title: 'ติดตามรายสัปดาห์',
      description: 'กดปุ่ม รายสัปดาห์ ในแต่ละเดือน เพื่อแตกแผนงานออกเป็น Week 1-4 และติ๊กเมื่อทำสำเร็จ',
      highlight: 'Weekly Focus'
    },
    {
      icon: '🏆',
      title: 'ดูความสำเร็จใน Portfolio',
      description: 'เป้าหมายที่ทำครบ 100% จะปลดล็อกเป็นผลงานในหน้า My Portfolio จะได้รู้ผลงานของที่เราพยามมา:)',
      highlight: 'Portfolio'
    }
  ];

  // First time guide
  useEffect(() => {
    const hasSeenGuide = localStorage.getItem('master-dashboard-guide-seen');

    if (!hasSeenGuide) {
      setIsGuideOpen(true);
    }
  }, []);

  // LINE Login init
  useEffect(() => {
    const initLineLogin = async () => {
      try {
        const liffId = import.meta.env.VITE_LINE_LIFF_ID || '2010157893-64UBOxaU';

        if (!liffId) {
          setLineError('ยังไม่ได้ตั้งค่า VITE_LINE_LIFF_ID ในไฟล์ .env');
          setIsLineLoading(false);
          return;
        }

        await liff.init({ liffId });

        if (liff.isLoggedIn()) {
          const profile = await liff.getProfile();

          setLineUser({
            userId: profile.userId,
            displayName: profile.displayName,
            pictureUrl: profile.pictureUrl,
            statusMessage: profile.statusMessage
          });
        }
      } catch (error) {
        console.error('LINE LIFF ERROR:', error);
        setLineError(
          error instanceof Error
            ? error.message
            : 'เชื่อมต่อ LINE Login ไม่สำเร็จ กรุณาเช็ก LIFF ID และ Endpoint URL'
        );
      } finally {
        setIsLineLoading(false);
      }
    };

    initLineLogin();
  }, []);

  // Load data from Firebase after LINE Login
  useEffect(() => {
    const loadUserDataFromFirebase = async () => {
      if (!lineUser?.userId) return;

      try {
        setIsFirebaseLoaded(false);

        const userDocRef = doc(db, 'users', lineUser.userId);
        const userSnap = await getDoc(userDocRef);

        if (userSnap.exists()) {
          const data = userSnap.data();

          if (Array.isArray(data.goals)) {
            setGoals(data.goals);
          }

          if (Array.isArray(data.milestones)) {
            setMilestones(data.milestones);
          }

          if (Array.isArray(data.weeklyTracks)) {
            setWeeklyTracks(data.weeklyTracks);
          }

          if (data.monthTags && typeof data.monthTags === 'object') {
            setMonthTags(data.monthTags as Record<string, string>);
          }
        } else {
          await setDoc(userDocRef, {
            profile: {
              userId: lineUser.userId,
              displayName: lineUser.displayName,
              pictureUrl: lineUser.pictureUrl || '',
              statusMessage: lineUser.statusMessage || ''
            },
            goals,
            milestones,
            weeklyTracks,
            monthTags,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
      } catch (error) {
        console.error('LOAD FIREBASE ERROR:', error);
        alert('โหลดข้อมูลจาก Firebase ไม่สำเร็จ กรุณาเช็ก Firestore Rules');
      } finally {
        setIsFirebaseLoaded(true);
      }
    };

    loadUserDataFromFirebase();
  }, [lineUser?.userId]);

  // Auto save data to Firebase
  useEffect(() => {
    const saveUserDataToFirebase = async () => {
      if (!lineUser?.userId) return;
      if (!isFirebaseLoaded) return;

      try {
        setIsSavingFirebase(true);

        const userDocRef = doc(db, 'users', lineUser.userId);

        await setDoc(
          userDocRef,
          {
            profile: {
              userId: lineUser.userId,
              displayName: lineUser.displayName,
              pictureUrl: lineUser.pictureUrl || '',
              statusMessage: lineUser.statusMessage || ''
            },
            goals,
            milestones,
            weeklyTracks,
            monthTags,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      } catch (error) {
        console.error('SAVE FIREBASE ERROR:', error);
      } finally {
        setIsSavingFirebase(false);
      }
    };

    const timeout = window.setTimeout(() => {
      saveUserDataToFirebase();
    }, 700);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [
    goals,
    milestones,
    weeklyTracks,
    monthTags,
    lineUser?.userId,
    isFirebaseLoaded
  ]);

  // --- 4. Helper Functions ---
  const calculateCountdown = (targetDateStr: string) => {
    const start = new Date();
    const end = new Date(targetDateStr);
    const diffTime = end.getTime() - start.getTime();

    if (diffTime <= 0) return { months: 0, days: 0 };

    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return {
      months: Math.floor(diffDays / 30),
      days: diffDays % 30
    };
  };

  const generateTimeline = (targetDateStr: string) => {
    const start = new Date();
    const end = new Date(targetDateStr);
    const thaiMonths = [
      'มกราคม',
      'กุมภาพันธ์',
      'มีนาคม',
      'เมษายน',
      'พฤษภาคม',
      'มิถุนายน',
      'กรกฎาคม',
      'สิงหาคม',
      'กันยายน',
      'ตุลาคม',
      'พฤศจิกายน',
      'ธันวาคม'
    ];

    const monthsArray: string[] = [];
    let current = new Date(start.getFullYear(), start.getMonth(), 1);
    const target = new Date(end.getFullYear(), end.getMonth(), 1);

    if (target <= current) {
      return [`${thaiMonths[current.getMonth()]} ${current.getFullYear()}`];
    }

    while (current <= target) {
      monthsArray.push(`${thaiMonths[current.getMonth()]} ${current.getFullYear()}`);
      current.setMonth(current.getMonth() + 1);
    }

    return monthsArray;
  };

  const calculateGoalProgress = (goalId: string) => {
    const goalMilestones = milestones.filter(m => m.goalId === goalId);

    if (goalMilestones.length === 0) return 0;

    return Math.round(
      (goalMilestones.filter(m => m.status === 'Done').length / goalMilestones.length) * 100
    );
  };

  // --- 5. Handlers ---
  const handleLineLogin = () => {
    if (!liff.isLoggedIn()) {
      liff.login({
        redirectUri: window.location.href
      });
    }
  };

  const handleLineLogout = () => {
    if (liff.isLoggedIn()) {
      liff.logout();
    }

    setLineUser(null);
    setIsFirebaseLoaded(false);
    window.location.reload();
  };

  const switchView = (view: 'dashboard' | 'roadmap' | 'portfolio', goalId: string | null = null) => {
    setSelectedGoalId(goalId);
    setCurrentView(view);
  };

  const closeGuide = () => {
    localStorage.setItem('master-dashboard-guide-seen', 'true');
    setIsGuideOpen(false);
    setGuideStep(0);
  };

  const nextGuideStep = () => {
    if (guideStep < guideSteps.length - 1) {
      setGuideStep(prev => prev + 1);
    } else {
      closeGuide();
    }
  };

  const previousGuideStep = () => {
    if (guideStep > 0) {
      setGuideStep(prev => prev - 1);
    }
  };

  const toggleMonthExpand = (monthStr: string) => {
    setExpandedMonths(prev => ({ ...prev, [monthStr]: !prev[monthStr] }));
  };

  const toggleWeeklyCheckbox = (goalId: string, period: string, weekNum: number) => {
    const exists = weeklyTracks.some(
      w => w.goalId === goalId && w.period === period && w.weekNumber === weekNum
    );

    if (exists) {
      setWeeklyTracks(
        weeklyTracks.map(w =>
          w.goalId === goalId && w.period === period && w.weekNumber === weekNum
            ? { ...w, isCompleted: !w.isCompleted }
            : w
        )
      );
    } else {
      setWeeklyTracks([
        ...weeklyTracks,
        {
          id: 'w_' + Date.now(),
          goalId,
          period,
          weekNumber: weekNum,
          text: `แผนงานสัปดาห์ที่ ${weekNum}`,
          isCompleted: true
        }
      ]);
    }
  };

  const updateWeeklyText = (goalId: string, period: string, weekNum: number, newText: string) => {
    const exists = weeklyTracks.some(
      w => w.goalId === goalId && w.period === period && w.weekNumber === weekNum
    );

    if (exists) {
      setWeeklyTracks(
        weeklyTracks.map(w =>
          w.goalId === goalId && w.period === period && w.weekNumber === weekNum
            ? { ...w, text: newText }
            : w
        )
      );
    } else {
      setWeeklyTracks([
        ...weeklyTracks,
        {
          id: 'w_' + Date.now(),
          goalId,
          period,
          weekNumber: weekNum,
          text: newText,
          isCompleted: false
        }
      ]);
    }
  };

  const getWeeklyData = (goalId: string, period: string, weekNum: number) => {
    const found = weeklyTracks.find(
      w => w.goalId === goalId && w.period === period && w.weekNumber === weekNum
    );

    return found || { isCompleted: false, text: `กำหนดแผนงานสัปดาห์ที่ ${weekNum}...` };
  };

  const handleOpenGoalModal = (goal: Goal | null = null) => {
    if (goal) {
      setGoalFormData({ ...goal });
    } else {
      setGoalFormData({
        id: 'g_' + Date.now(),
        title: '',
        targetDate: '',
        category: uniqueCategories[0] || 'General'
      });
    }

    setIsGoalModalOpen(true);
  };

  const saveGoal = (e: FormEvent) => {
    e.preventDefault();

    if (!goalFormData) return;

    setGoals(
      goals.some(g => g.id === goalFormData.id)
        ? goals.map(g => (g.id === goalFormData.id ? goalFormData : g))
        : [...goals, goalFormData]
    );

    setIsGoalModalOpen(false);
  };

  const deleteGoal = (id: string) => {
    if (window.confirm('ยืนยันการลบเป้าหมายนี้? แผนงานย่อยทั้งหมดจะหายไปด้วย')) {
      setGoals(goals.filter(g => g.id !== id));
      setMilestones(milestones.filter(m => m.goalId !== id));
      setWeeklyTracks(weeklyTracks.filter(w => w.goalId !== id));
      setIsGoalModalOpen(false);

      if (currentView === 'roadmap') switchView('dashboard');
    }
  };

  const handleOpenMilestoneModal = (milestone: Milestone | null = null, defaultPeriod: string = '') => {
    if (milestone) {
      setMilestoneFormData({ ...milestone });
    } else {
      setMilestoneFormData({
        id: 'm_' + Date.now(),
        goalId: selectedGoalId || '',
        title: '',
        description: '',
        period: defaultPeriod,
        status: 'Todo'
      });
    }

    setIsMilestoneModalOpen(true);
  };

  const saveMilestone = (e: FormEvent) => {
    e.preventDefault();

    if (!milestoneFormData) return;

    setMilestones(
      milestones.some(m => m.id === milestoneFormData.id)
        ? milestones.map(m => (m.id === milestoneFormData.id ? milestoneFormData : m))
        : [...milestones, milestoneFormData]
    );

    setIsMilestoneModalOpen(false);
  };

  const deleteMilestone = (id: string) => {
    if (window.confirm('ลบแผนงานนี้?')) {
      setMilestones(milestones.filter(m => m.id !== id));
      setIsMilestoneModalOpen(false);
    }
  };

  const toggleStatus = (id: string, currentStatus: string) => {
    const next = currentStatus === 'Todo' ? 'Doing' : currentStatus === 'Doing' ? 'Done' : 'Todo';

    setMilestones(
      milestones.map(m => (m.id === id ? { ...m, status: next as Milestone['status'] } : m))
    );
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetPeriod: string) => {
    e.preventDefault();

    const id = e.dataTransfer.getData('ms_id');

    setMilestones(milestones.map(m => (m.id === id ? { ...m, period: targetPeriod } : m)));
  };

  const activeGoal = goals.find(g => g.id === selectedGoalId);

  // ================= RENDER =================
  return (
    <div className="min-h-screen bg-[#FDFBF7] p-6 md:p-10 font-sans text-[#33312E] selection:bg-[#D4C3A3] selection:text-white">
      {/* ----------------- VIEW 1: DASHBOARD ----------------- */}
      {currentView === 'dashboard' && (
        <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in duration-300">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-[#EBE6DF] pb-6">
            <div>
              <p className="text-[#A38A6A] text-xs font-semibold tracking-widest uppercase mb-2 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A38A6A]"></span> Personal Command Center
              </p>

              <h1 className="text-4xl md:text-5xl font-light tracking-tight text-[#1A1918]">
                Ultra <span className="font-medium">Dashboard</span>
              </h1>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setIsGuideOpen(true)}
                className="px-5 py-3 bg-white border border-[#EBE6DF] hover:border-[#A38A6A] text-[#1A1918] rounded-xl text-sm font-medium transition-colors shadow-sm flex items-center gap-2"
              >
                ✨ Guide
              </button>

              <button
                onClick={() => switchView('portfolio')}
                className="px-5 py-3 bg-white border border-[#EBE6DF] hover:border-[#A38A6A] text-[#1A1918] rounded-xl text-sm font-medium transition-colors shadow-sm flex items-center gap-2"
              >
                🏆 My Portfolio
              </button>

              <button
                onClick={() => handleOpenGoalModal(null)}
                className="px-6 py-3 bg-[#33312E] hover:bg-[#1A1918] text-white rounded-xl text-sm font-medium transition-colors shadow-lg"
              >
                + Create New Goal
              </button>
            </div>
          </div>

          {/* LINE Login + Firebase Status Box */}
          <div className="rounded-[2rem] border border-[#EBE6DF] bg-white p-5 shadow-sm">
            {isLineLoading ? (
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 animate-pulse rounded-full bg-[#EBE6DF]"></div>
                <div>
                  <p className="text-sm font-medium text-[#1A1918]">กำลังเชื่อมต่อ LINE...</p>
                  <p className="text-xs text-[#827D76]">กรุณารอสักครู่</p>
                </div>
              </div>
            ) : lineError ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {lineError}
              </div>
            ) : lineUser ? (
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-4">
                  {lineUser.pictureUrl ? (
                    <img
                      src={lineUser.pictureUrl}
                      alt={lineUser.displayName}
                      className="h-14 w-14 rounded-full border border-[#EBE6DF] object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#06C755] text-xs font-bold text-white">
                      LINE
                    </div>
                  )}

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#A38A6A]">
                      Logged in with LINE
                    </p>
                    <p className="text-base font-semibold text-[#1A1918]">
                      {lineUser.displayName}
                    </p>
                    <p className="text-xs text-[#827D76]">
                      User ID: {lineUser.userId}
                    </p>
                    <p className="mt-1 text-xs text-[#2F6B4A]">
                      {!isFirebaseLoaded
                        ? '⏳ Loading saved data...'
                        : isSavingFirebase
                          ? '💾 Saving...'
                          : '✅ Firebase autosave enabled'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleLineLogout}
                  className="rounded-xl border border-[#EBE6DF] bg-white px-4 py-2 text-xs font-medium text-[#827D76] transition hover:border-[#A38A6A] hover:text-[#1A1918]"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#A38A6A]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#06C755]"></span>
                    LINE Account
                  </p>
                  <h3 className="text-lg font-semibold text-[#1A1918]">
                    เข้าสู่ระบบด้วย LINE
                  </h3>
                  <p className="mt-1 text-sm text-[#827D76]">
                    ใช้บัญชี LINE เพื่อผูกข้อมูล Dashboard กับผู้ใช้ของคุณ
                  </p>
                </div>

                <button
                  onClick={handleLineLogin}
                  className="rounded-2xl bg-[#06C755] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:scale-[1.01] hover:bg-[#05B94F] active:scale-[0.98]"
                >
                  💬 Login with LINE
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {goals.map(goal => {
              const countdown = calculateCountdown(goal.targetDate);
              const progress = calculateGoalProgress(goal.id);

              return (
                <div
                  key={goal.id}
                  onClick={() => switchView('roadmap', goal.id)}
                  className="bg-white p-6 rounded-[2rem] border border-[#EBE6DF] shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer flex flex-col h-full group"
                >
                  <div className="flex justify-between items-start mb-4">
                    <span className="text-[10px] font-bold text-[#A38A6A] bg-[#FDFBF7] border border-[#EBE6DF] px-2 py-1 rounded-md uppercase tracking-wider">
                      {goal.category}
                    </span>

                    <button
                      onClick={e => {
                        e.stopPropagation();
                        handleOpenGoalModal(goal);
                      }}
                      className="text-[#A38A6A] opacity-0 group-hover:opacity-100 transition-opacity text-xs hover:underline"
                    >
                      Edit
                    </button>
                  </div>

                  <h3 className="text-xl font-semibold text-[#1A1918] mb-1 line-clamp-2">
                    {goal.title}
                  </h3>

                  <p className="text-xs text-[#827D76] mb-6 flex items-center gap-1.5">
                    🗓️{' '}
                    {new Date(goal.targetDate).toLocaleDateString('th-TH', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </p>

                  <div className="mt-auto pt-5 border-t border-[#F5F3EF]">
                    <div className="flex justify-between items-end mb-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-widest text-[#827D76] font-bold mb-0.5">
                          Time Left
                        </p>

                        <p className="text-[#1A1918] font-medium text-sm">
                          {countdown.months} เดือน {countdown.days} วัน
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-widest text-[#827D76] font-bold mb-0.5">
                          Progress
                        </p>

                        <p className="text-[#A38A6A] font-bold text-sm">{progress}%</p>
                      </div>
                    </div>

                    <div className="w-full bg-[#EBE6DF] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#A38A6A] h-full transition-all duration-700"
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div
              onClick={() => handleOpenGoalModal(null)}
              className="bg-[#FDFBF7] p-6 rounded-[2rem] border-2 border-dashed border-[#D1CCC5] flex flex-col items-center justify-center text-center cursor-pointer hover:border-[#A38A6A] hover:bg-white transition-all min-h-[250px]"
            >
              <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center border border-[#EBE6DF] mb-3 shadow-sm text-[#A38A6A]">
                <span className="text-xl">+</span>
              </div>

              <h3 className="text-[#1A1918] font-medium mb-1">Add Another Goal</h3>

              <p className="text-xs text-[#827D76]">ตั้งเป้าหมายใหม่แล้วเริ่มสร้าง Roadmap</p>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- VIEW 2: PORTFOLIO ----------------- */}
      {currentView === 'portfolio' && (
        <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in duration-300">
          <button
            onClick={() => switchView('dashboard')}
            className="flex items-center gap-2 text-sm font-medium text-[#827D76] hover:text-[#1A1918] transition-colors mb-2"
          >
            <span>&larr;</span> Back to Dashboard
          </button>

          <div className="border-b border-[#EBE6DF] pb-6">
            <p className="text-[#A38A6A] text-xs font-semibold tracking-widest uppercase mb-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A38A6A]"></span> Achievement Board
            </p>

            <h1 className="text-4xl md:text-5xl font-light tracking-tight text-[#1A1918]">
              My <span className="font-medium">Portfolio</span>
            </h1>

            <p className="text-[#827D76] mt-4 text-sm max-w-xl">
              ศูนย์รวมเป้าหมายทั้งหมดที่คุณต้องมาอยู่ในนี้ ถ้าทำสำเร็จแล้วจะมองเห็นแบบชัดเจน
              ถ้ายังไม่สำเร็จหรือว่ากำลังทำมันก็จะจางๆ ขอให้พิชิตเป้าหมายได้ทุกคนนะ :)
            </p>
          </div>

          {uniqueCategories.map(category => {
            const catGoals = goals.filter(g => g.category === category);

            if (catGoals.length === 0) return null;

            return (
              <div key={category} className="space-y-6">
                <h2 className="text-xl font-semibold text-[#1A1918] flex items-center gap-2">
                  <span className="w-1.5 h-6 bg-[#A38A6A] rounded-full"></span> {category}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {catGoals.map(goal => {
                    const progress = calculateGoalProgress(goal.id);
                    const isCompleted = progress === 100;

                    return (
                      <div
                        key={goal.id}
                        className={`bg-white p-6 rounded-[2rem] border border-[#EBE6DF] flex flex-col transition-all duration-500 ${
                          isCompleted
                            ? 'opacity-100 shadow-[0_8px_30px_rgb(0,0,0,0.06)] scale-100 ring-1 ring-[#D4C3A3]'
                            : 'opacity-40 grayscale-[50%] hover:opacity-100 hover:grayscale-0 hover:shadow-md'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-3">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-md uppercase tracking-wider ${
                              isCompleted
                                ? 'bg-[#E8F2EC] text-[#2F6B4A]'
                                : 'bg-[#FDFBF7] text-[#827D76] border border-[#EBE6DF]'
                            }`}
                          >
                            {isCompleted ? '🎉 Achieved' : '⏳ In Progress'}
                          </span>
                        </div>

                        <h3 className="text-lg font-semibold text-[#1A1918] mb-1 leading-snug">
                          {goal.title}
                        </h3>

                        <p className="text-xs text-[#827D76] mb-4">
                          Target:{' '}
                          {new Date(goal.targetDate).toLocaleDateString('th-TH', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          })}
                        </p>

                        <div className="mt-auto pt-4 border-t border-[#F5F3EF]">
                          <div className="w-full bg-[#EBE6DF] h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-700 ${
                                isCompleted ? 'bg-[#2F6B4A]' : 'bg-[#A38A6A]'
                              }`}
                              style={{ width: `${progress}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ----------------- VIEW 3: ROADMAP ----------------- */}
      {currentView === 'roadmap' && activeGoal && (
        <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-300">
          <button
            onClick={() => switchView('dashboard')}
            className="flex items-center gap-2 text-sm font-medium text-[#827D76] hover:text-[#1A1918] transition-colors mb-2"
          >
            <span>&larr;</span> Back to Dashboard
          </button>

          <div className="bg-white p-8 md:p-10 rounded-[2rem] border border-[#EBE6DF] shadow-sm">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8">
              <div>
                <p className="text-[#A38A6A] text-xs font-bold tracking-widest uppercase mb-2">
                  {activeGoal.category}
                </p>

                <h1 className="text-4xl md:text-5xl font-semibold text-[#1A1918] mb-4">
                  {activeGoal.title}
                </h1>

                <div className="flex items-center gap-3">
                  <div className="bg-[#F5F3EF] border border-[#EBE6DF] px-4 py-2 rounded-xl">
                    <span className="text-[#827D76] text-sm mr-2">Target Date:</span>
                    <span className="font-medium">
                      {new Date(activeGoal.targetDate).toLocaleDateString('th-TH', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                      })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right w-full md:w-auto bg-[#FDFBF7] p-6 rounded-2xl border border-[#EBE6DF]">
                <p className="text-[#827D76] text-xs font-bold uppercase tracking-widest mb-1">
                  Time Remaining
                </p>

                <div className="flex items-baseline gap-2 justify-end">
                  <span className="text-4xl font-light text-[#1A1918]">
                    {calculateCountdown(activeGoal.targetDate).months}
                  </span>

                  <span className="text-[#827D76] text-sm font-medium">เดือน</span>

                  <span className="text-4xl font-light text-[#1A1918] ml-2">
                    {calculateCountdown(activeGoal.targetDate).days}
                  </span>

                  <span className="text-[#827D76] text-sm font-medium">วัน</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-xl font-semibold text-[#1A1918] mb-6 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-[#A38A6A] rounded-full"></span> Monthly Execution Plan
            </h2>

            <div className="flex gap-6 overflow-x-auto pb-8 items-start hide-scrollbar">
              {generateTimeline(activeGoal.targetDate).map((month, index) => {
                const monthTasks = milestones.filter(
                  m => m.goalId === activeGoal.id && m.period === month
                );
                const isCurrentMonth = index === 0;
                const isExpanded = expandedMonths[month];
                const tagText = monthTags[month];

                return (
                  <div
                    key={month}
                    onDrop={e => handleDrop(e, month)}
                    onDragOver={e => e.preventDefault()}
                    className="w-[330px] shrink-0 flex flex-col gap-4"
                  >
                    <div
                      className={`flex justify-between items-start px-4 py-3 rounded-xl border transition-colors ${
                        isCurrentMonth
                          ? 'bg-[#33312E] text-white border-[#33312E]'
                          : 'bg-white border-[#EBE6DF]'
                      }`}
                    >
                      <div className="flex flex-col gap-1.5 items-start w-full">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-sm">{month}</h3>

                          <button
                            onClick={() => setEditingTagMonth(month)}
                            className={`text-[10px] ${
                              isCurrentMonth
                                ? 'text-white/60 hover:text-white'
                                : 'text-[#A38A6A] hover:text-[#1A1918]'
                            } transition-colors`}
                            title="ตั้งป้ายกำกับเดือน"
                          >
                            ✏️
                          </button>
                        </div>

                        {editingTagMonth === month ? (
                          <input
                            autoFocus
                            type="text"
                            defaultValue={tagText || ''}
                            onBlur={e => {
                              setMonthTags(prev => ({
                                ...prev,
                                [month]: e.target.value.trim()
                              }));
                              setEditingTagMonth(null);
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              } else if (e.key === 'Escape') {
                                setEditingTagMonth(null);
                              }
                            }}
                            className="w-[140px] text-[10px] font-medium px-2 py-1 rounded-md border border-[#D1CCC5] focus:outline-none focus:border-[#A38A6A] bg-white text-[#33312E] shadow-sm"
                            placeholder="+ เพิ่มป้ายกำกับ"
                          />
                        ) : (
                          tagText && (
                            <span
                              onClick={() => setEditingTagMonth(month)}
                              className={`cursor-pointer text-[10px] font-bold px-2 py-0.5 rounded-md leading-none ${
                                isCurrentMonth
                                  ? 'bg-red-500/20 text-red-200 border border-red-500/30'
                                  : 'bg-[#FFF0F0] text-[#D35F5F] border border-[#FAD4D4]'
                              }`}
                              title="คลิกเพื่อแก้ไข"
                            >
                              {tagText}
                            </span>
                          )
                        )}
                      </div>

                      <button
                        onClick={() => toggleMonthExpand(month)}
                        className={`shrink-0 text-[10px] font-bold px-2.5 py-1.5 rounded-md transition-colors ${
                          isCurrentMonth
                            ? 'bg-white/10 hover:bg-white/20 text-white'
                            : 'bg-[#F5F3EF] hover:bg-[#EBE6DF] text-[#827D76]'
                        }`}
                      >
                        {isExpanded ? '✕ ปิด' : '🔎 รายสัปดาห์'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="bg-[#F9F7F4] p-3.5 rounded-2xl border border-[#EBE6DF] space-y-2 animate-in fade-in zoom-in-95 duration-200">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#A38A6A] mb-2 px-1">
                          📊 Weekly Focus (Click to edit)
                        </p>

                        {[1, 2, 3, 4].map(weekNum => {
                          const weekData = getWeeklyData(activeGoal.id, month, weekNum);

                          return (
                            <div
                              key={weekNum}
                              className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                                weekData.isCompleted
                                  ? 'bg-[#FDFDFD] border-[#D1E6D9] opacity-70'
                                  : 'bg-white border-[#EBE6DF] hover:border-[#CFC9C0]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={weekData.isCompleted}
                                onChange={() =>
                                  toggleWeeklyCheckbox(activeGoal.id, month, weekNum)
                                }
                                className="mt-1 w-4 h-4 text-[#A38A6A] rounded border-[#D1CCC5] focus:ring-[#A38A6A] cursor-pointer"
                              />

                              <div className="w-full">
                                <span className="block text-[9px] font-bold uppercase tracking-wider text-[#A38A6A] mb-0.5">
                                  Week {weekNum}
                                </span>

                                <input
                                  type="text"
                                  value={weekData.text}
                                  onChange={e =>
                                    updateWeeklyText(
                                      activeGoal.id,
                                      month,
                                      weekNum,
                                      e.target.value
                                    )
                                  }
                                  className={`w-full bg-transparent border-b border-transparent focus:border-[#A38A6A] focus:outline-none text-xs transition-colors p-0 focus:ring-0 ${
                                    weekData.isCompleted
                                      ? 'text-[#827D76] line-through'
                                      : 'text-[#33312E]'
                                  }`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 min-h-[120px]">
                      {monthTasks.map(task => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={e => e.dataTransfer.setData('ms_id', task.id)}
                          className="group bg-white p-4 rounded-2xl border border-[#EBE6DF] shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] cursor-grab active:cursor-grabbing hover:border-[#D1CCC5] transition-all"
                        >
                          <div className="flex justify-between items-start mb-2">
                            <div
                              onClick={() => toggleStatus(task.id, task.status)}
                              className={`cursor-pointer px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                                task.status === 'Done'
                                  ? 'bg-[#E8F2EC] text-[#2F6B4A] border-[#D1E6D9]'
                                  : task.status === 'Doing'
                                    ? 'bg-[#FFF8E7] text-[#9E6E00] border-[#F2E4C4]'
                                    : 'bg-[#F2F0ED] text-[#6B6863] border-[#E6E2DB]'
                              }`}
                            >
                              {task.status}
                            </div>

                            <button
                              onClick={() => handleOpenMilestoneModal(task)}
                              className="text-[#A38A6A] opacity-0 group-hover:opacity-100 transition-opacity text-xs"
                            >
                              Edit
                            </button>
                          </div>

                          <h4 className="text-[#1A1918] font-medium leading-snug mb-1.5 text-sm">
                            {task.title}
                          </h4>

                          {task.description && (
                            <p className="text-xs text-[#827D76] leading-relaxed whitespace-pre-line line-clamp-2">
                              {task.description}
                            </p>
                          )}
                        </div>
                      ))}

                      <button
                        onClick={() => handleOpenMilestoneModal(null, month)}
                        className="w-full py-3 border border-dashed border-[#D1CCC5] rounded-xl text-[#827D76] text-xs font-medium hover:border-[#A38A6A] hover:text-[#A38A6A] hover:bg-white transition-all flex items-center justify-center gap-2"
                      >
                        <span>+</span> Add Milestone
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= FIRST TIME GUIDE MODAL ================= */}
      {isGuideOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1A1918]/40 backdrop-blur-md p-4 animate-in fade-in duration-300">
          <div className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-[#EBE6DF] bg-white shadow-[0_30px_80px_rgba(0,0,0,0.18)] animate-in zoom-in-95 slide-in-from-bottom-6 duration-500">
            <div className="absolute -top-24 -right-24 h-48 w-48 rounded-full bg-[#D4C3A3]/30 blur-3xl"></div>
            <div className="absolute -bottom-24 -left-24 h-48 w-48 rounded-full bg-[#A38A6A]/20 blur-3xl"></div>

            <div className="relative p-6 md:p-8">
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.25em] text-[#A38A6A]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#A38A6A]"></span>
                    First Visit Guide
                  </p>

                  <h2 className="text-2xl md:text-3xl font-light tracking-tight text-[#1A1918]">
                    Welcome to <span className="font-semibold">Ultra Dashboard</span>
                  </h2>
                </div>

                <button
                  onClick={closeGuide}
                  className="rounded-full border border-[#EBE6DF] bg-white/80 px-3 py-1.5 text-sm text-[#827D76] transition hover:border-[#A38A6A] hover:text-[#1A1918]"
                >
                  ✕
                </button>
              </div>

              <div
                className="mb-6 rounded-[1.5rem] border border-[#EBE6DF] bg-[#FDFBF7] p-5 shadow-inner animate-in fade-in slide-in-from-right-4 duration-300"
                key={guideStep}
              >
                <div className="mb-4 flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-4xl shadow-sm border border-[#EBE6DF] animate-bounce">
                    {guideSteps[guideStep].icon}
                  </div>

                  <div>
                    <span className="mb-1 inline-flex rounded-full bg-[#33312E] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {guideSteps[guideStep].highlight}
                    </span>

                    <h3 className="text-xl font-semibold text-[#1A1918]">
                      {guideSteps[guideStep].title}
                    </h3>
                  </div>
                </div>

                <p className="text-sm leading-7 text-[#6B6863]">
                  {guideSteps[guideStep].description}
                </p>
              </div>

              <div className="mb-6 flex justify-center gap-2">
                {guideSteps.map((_, index) => (
                  <button
                    key={index}
                    onClick={() => setGuideStep(index)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      index === guideStep
                        ? 'w-8 bg-[#A38A6A]'
                        : 'w-2 bg-[#D1CCC5] hover:bg-[#A38A6A]/60'
                    }`}
                    aria-label={`Go to guide step ${index + 1}`}
                  />
                ))}
              </div>

              <div className="mb-6 grid grid-cols-4 gap-2">
                {guideSteps.map((step, index) => (
                  <div
                    key={step.title}
                    className={`rounded-2xl border p-3 text-center transition-all duration-300 ${
                      index === guideStep
                        ? 'border-[#A38A6A] bg-[#FDFBF7] shadow-sm scale-105'
                        : 'border-[#EBE6DF] bg-white opacity-50'
                    }`}
                  >
                    <div className="mb-1 text-xl">{step.icon}</div>

                    <p className="hidden md:block text-[9px] font-bold text-[#827D76] leading-tight">
                      {step.highlight}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[#F5F3EF] pt-5">
                <button
                  onClick={previousGuideStep}
                  disabled={guideStep === 0}
                  className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                    guideStep === 0
                      ? 'cursor-not-allowed text-[#D1CCC5]'
                      : 'text-[#827D76] hover:bg-[#F5F3EF] hover:text-[#1A1918]'
                  }`}
                >
                  ย้อนกลับ
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={closeGuide}
                    className="rounded-xl border border-[#EBE6DF] bg-white px-4 py-2.5 text-sm font-medium text-[#827D76] transition hover:border-[#A38A6A] hover:text-[#1A1918]"
                  >
                    ข้าม
                  </button>

                  <button
                    onClick={nextGuideStep}
                    className="rounded-xl bg-[#33312E] px-5 py-2.5 text-sm font-medium text-white shadow-lg transition hover:bg-[#1A1918] hover:scale-[1.02] active:scale-[0.98]"
                  >
                    {guideStep === guideSteps.length - 1 ? 'เริ่มใช้งานเลย' : 'ถัดไป →'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= GOAL MODAL ================= */}
      {isGoalModalOpen && goalFormData && (
        <div className="fixed inset-0 bg-[#1A1918]/20 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-[#EBE6DF]">
            <div className="px-6 py-5 border-b border-[#F5F3EF] flex justify-between items-center bg-[#FDFBF7]">
              <h3 className="font-medium text-[#1A1918]">
                {goals.some(g => g.id === goalFormData.id) ? 'Edit Goal' : 'New Goal setup'}
              </h3>

              <button
                onClick={() => setIsGoalModalOpen(false)}
                className="text-[#827D76] hover:text-[#1A1918]"
              >
                &times;
              </button>
            </div>

            <form onSubmit={saveGoal} className="p-6 space-y-5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                  Target Name
                </label>

                <input
                  type="text"
                  value={goalFormData.title}
                  onChange={e => setGoalFormData({ ...goalFormData, title: e.target.value })}
                  required
                  className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-4 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                  placeholder="เช่น สอบ IELTS ให้ได้ 7.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                    Deadline
                  </label>

                  <input
                    type="date"
                    value={goalFormData.targetDate}
                    onChange={e =>
                      setGoalFormData({ ...goalFormData, targetDate: e.target.value })
                    }
                    required
                    className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-4 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                    Category
                  </label>

                  <input
                    type="text"
                    list="category-suggestions"
                    value={goalFormData.category}
                    onChange={e =>
                      setGoalFormData({ ...goalFormData, category: e.target.value })
                    }
                    className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-4 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                    placeholder="เลือกหรือพิมพ์ใหม่"
                  />

                  <datalist id="category-suggestions">
                    {uniqueCategories.map(cat => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="pt-4 flex justify-between border-t border-[#F5F3EF]">
                {goals.some(g => g.id === goalFormData.id) ? (
                  <button
                    type="button"
                    onClick={() => deleteGoal(goalFormData.id)}
                    className="text-[#D35F5F] text-sm hover:underline font-medium"
                  >
                    Delete
                  </button>
                ) : (
                  <div></div>
                )}

                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#33312E] hover:bg-[#1A1918] text-white rounded-xl text-sm font-medium transition-colors"
                >
                  Save Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MILESTONE MODAL ================= */}
      {isMilestoneModalOpen && milestoneFormData && activeGoal && (
        <div className="fixed inset-0 bg-[#1A1918]/20 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-[#EBE6DF]">
            <div className="px-6 py-5 border-b border-[#F5F3EF] flex justify-between items-center bg-[#FDFBF7]">
              <h3 className="font-medium text-[#1A1918]">
                {milestones.some(m => m.id === milestoneFormData.id)
                  ? 'Edit Milestone'
                  : `Add Plan to ${milestoneFormData.period}`}
              </h3>

              <button
                onClick={() => setIsMilestoneModalOpen(false)}
                className="text-[#827D76] hover:text-[#1A1918]"
              >
                &times;
              </button>
            </div>

            <form onSubmit={saveMilestone} className="p-6 space-y-5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                  Title
                </label>

                <input
                  type="text"
                  value={milestoneFormData.title}
                  onChange={e =>
                    setMilestoneFormData({ ...milestoneFormData, title: e.target.value })
                  }
                  required
                  className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-4 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                  Action Plan
                </label>

                <textarea
                  value={milestoneFormData.description}
                  onChange={e =>
                    setMilestoneFormData({
                      ...milestoneFormData,
                      description: e.target.value
                    })
                  }
                  rows={3}
                  className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-4 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                ></textarea>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                    Period
                  </label>

                  <select
                    value={milestoneFormData.period}
                    onChange={e =>
                      setMilestoneFormData({ ...milestoneFormData, period: e.target.value })
                    }
                    className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-3 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                  >
                    {generateTimeline(activeGoal.targetDate).map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-[#827D76] mb-1.5">
                    Status
                  </label>

                  <select
                    value={milestoneFormData.status}
                    onChange={e =>
                      setMilestoneFormData({
                        ...milestoneFormData,
                        status: e.target.value as Milestone['status']
                      })
                    }
                    className="w-full bg-[#FDFBF7] border border-[#EBE6DF] rounded-xl px-3 py-2.5 text-sm text-[#1A1918] focus:outline-none focus:border-[#A38A6A]"
                  >
                    <option value="Todo">Todo</option>
                    <option value="Doing">Doing</option>
                    <option value="Done">Done</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 flex justify-between border-t border-[#F5F3EF]">
                {milestones.some(m => m.id === milestoneFormData.id) ? (
                  <button
                    type="button"
                    onClick={() => deleteMilestone(milestoneFormData.id)}
                    className="text-[#D35F5F] text-sm hover:underline font-medium"
                  >
                    Delete
                  </button>
                ) : (
                  <div></div>
                )}

                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#33312E] hover:bg-[#1A1918] text-white rounded-xl text-sm font-medium transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MasterDashboardPlanner;