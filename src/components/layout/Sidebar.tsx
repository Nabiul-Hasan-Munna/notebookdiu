
import React, { useEffect, useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Home,
  Compass,
  BookOpen,
  Bookmark,
  Bell,
  MessageSquare,
  Shield,
  ChevronRight,
  Loader2
} from 'lucide-react';

import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Course } from '../../types';

export const Sidebar: React.FC = () => {
  const { isAdmin, user } = useAuth();

  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const fetchEnrolledCourses = async () => {
      if (!user || user.role !== 'STUDENT') {
  setCourses([]);
  setCoursesLoading(false);
  return;
}

      try {
        setCoursesLoading(true);

        const enrolledCourses = await api.getEnrolledCourses();

        if (mounted) {
          setCourses(enrolledCourses);
        }
      } catch (error) {
        console.error('Failed to load enrolled courses:', error);

        if (mounted) {
          setCourses([]);
        }
      } finally {
        if (mounted) {
          setCoursesLoading(false);
        }
      }
    };

    fetchEnrolledCourses();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold transition-colors ${
      isActive
        ? 'bg-blue-50 text-blue-600 font-bold'
        : 'hover:bg-slate-50 hover:text-slate-900 text-slate-600'
    }`;

  const courseColors = [
    'bg-emerald-500',
    'bg-blue-500',
    'bg-amber-500',
    'bg-purple-500',
    'bg-rose-500'
  ];

  return (
    <aside className="space-y-6">

      {/* Navigation Card */}
      <nav className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm space-y-1 text-xs">

        <NavLink to="/feed" className={navClass}>
          <Home className="w-4 h-4" />
          <span>Home</span>
        </NavLink>

        <NavLink to="/explore" className={navClass}>
          <Compass className="w-4 h-4" />
          <span>Explore</span>
        </NavLink>

        <NavLink to="/courses" className={navClass}>
          <BookOpen className="w-4 h-4" />
          <span>My Courses</span>
        </NavLink>

        <NavLink to="/messages" className={navClass}>
          <MessageSquare className="w-4 h-4" />
          <span>Messages</span>
        </NavLink>

        <NavLink to="/saved" className={navClass}>
          <Bookmark className="w-4 h-4" />
          <span>Saved</span>
        </NavLink>

        <NavLink to="/notifications" className={navClass}>
          <Bell className="w-4 h-4" />
          <span>Notifications</span>
        </NavLink>

        {isAdmin && (
          <NavLink to="/admin" className={navClass}>
            <Shield className="w-4 h-4 text-blue-600" />
            <span className="text-blue-700 font-bold">
              Admin Portal
            </span>
          </NavLink>
        )}

      </nav>

      {/* My Courses Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">

        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            My Courses
          </h3>

          <Link
            to="/courses"
            className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
          >
            View All
          </Link>
        </div>

        <div className="space-y-2 text-xs font-medium">

          {coursesLoading ? (
            <div className="flex items-center gap-2 p-3 text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading courses...</span>
            </div>
          ) : courses.length === 0 ? (
            <div className="p-3 text-center">
              <BookOpen className="w-6 h-6 mx-auto mb-2 text-slate-300" />

              <p className="text-xs text-slate-500">
                No enrolled courses yet.
              </p>

              <Link
                to="/courses"
                className="inline-block mt-2 text-blue-600 font-semibold hover:text-blue-700"
              >
                Browse Courses
              </Link>
            </div>
          ) : (
            courses.map((course, index) => (
              <Link
                key={course.id}
                to={`/courses/${course.code}`}
                className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0">

                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      courseColors[index % courseColors.length]
                    }`}
                  />

                  <div className="min-w-0">
                    <span className="block text-slate-700 font-semibold group-hover:text-blue-600">
                      {course.code}
                    </span>

                    <span className="block text-slate-400 text-[11px] truncate max-w-[145px]">
                      {course.name}
                    </span>
                  </div>

                </div>

                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-500 shrink-0" />
              </Link>
            ))
          )}

        </div>
      </div>

    </aside>
  );
};
