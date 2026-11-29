
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Search,
  GraduationCap,
  Users,
  FileText,
  Loader2,
  CheckCircle2,
  Plus,
  X,
  RefreshCw,
} from 'lucide-react';

import { Navbar } from '../components/layout/Navbar';
import { api } from '../services/api';
import { Course } from '../types';
import { useAuth } from '../context/AuthContext';

export const CoursesPage: React.FC = () => {
  const { user, isAdmin } = useAuth();

  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyCourseId, setBusyCourseId] = useState<number | null>(null);

  const isStudent = user?.role === 'STUDENT';

  const loadCourses = async () => {
    setLoading(true);
    setError('');

    try {
      const courseList = await api.getCourses();
      setCourses(courseList);

      if (isStudent) {
        try {
          const enrolledCourses = await api.getEnrolledCourses();
          setEnrolledIds(enrolledCourses.map(course => course.id));
        } catch (err) {
          console.error('Failed to load enrolled courses:', err);
        }
      } else {
        setEnrolledIds([]);
      }
    } catch (err) {
      console.error('Failed to load courses:', err);
      setError(
        err instanceof Error ? err.message : 'Failed to load courses.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, [user?.id, isStudent]);

  const departments = useMemo(() => {
    return Array.from(
      new Set(
        courses
          .map(course => course.department_name)
          .filter((name): name is string => Boolean(name))
      )
    ).sort();
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return courses.filter(course => {
      const matchesSearch =
        !term ||
        course.code.toLowerCase().includes(term) ||
        course.name.toLowerCase().includes(term) ||
        (course.department_name || '').toLowerCase().includes(term);

      const matchesDepartment =
        department === 'all' ||
        course.department_name === department;

      return matchesSearch && matchesDepartment;
    });
  }, [courses, search, department]);

  const handleEnrollment = async (course: Course) => {
    setBusyCourseId(course.id);

    try {
      if (enrolledIds.includes(course.id)) {
        await api.unenrollFromCourse(course.id);
        setEnrolledIds(previous =>
          previous.filter(id => id !== course.id)
        );
      } else {
        await api.enrollInCourse(course.id);
        setEnrolledIds(previous => [...previous, course.id]);
      }
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Enrollment action failed.'
      );
    } finally {
      setBusyCourseId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page heading */}
        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-indigo-600">
            <GraduationCap size={18} />
            Academic Learning
          </div>

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                Course Catalog
              </h1>
              <p className="mt-2 text-slate-500">
                Discover courses, explore learning resources, and manage your enrollments.
              </p>
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <BookOpen size={17} />
              <span>{courses.length} available courses</span>
            </div>
          </div>
        </div>

        {/* Search and filters */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search by course code, name, or department..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X size={17} />
                </button>
              )}
            </div>

            <select
              value={department}
              onChange={event => setDepartment(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:w-64"
            >
              <option value="all">All Departments</option>
              {departments.map(name => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 size={34} className="mb-3 animate-spin text-indigo-600" />
            <p className="text-sm">Loading courses...</p>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="font-semibold text-red-700">{error}</p>
            <button
              onClick={loadCourses}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              <RefreshCw size={16} />
              Try Again
            </button>
          </div>
        )}

        {/* Course cards */}
        {!loading && !error && (
          <>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Showing {filteredCourses.length} of {courses.length} courses
              </p>

              {(search || department !== 'all') && (
                <button
                  onClick={() => {
                    setSearch('');
                    setDepartment('all');
                  }}
                  className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
                >
                  Clear filters
                </button>
              )}
            </div>

            {filteredCourses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <BookOpen size={36} className="mx-auto mb-3 text-slate-300" />
                <h3 className="font-semibold text-slate-800">
                  No courses found
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Try another search term or department.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredCourses.map(course => {
                  const enrolled = enrolledIds.includes(course.id);
                  const busy = busyCourseId === course.id;

                  return (
                    <article
                      key={course.id}
                      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-md"
                    >
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <BookOpen size={23} />
                        </div>

                        {enrolled && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 size={14} />
                            Enrolled
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                        {course.code}
                      </p>

                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {course.name}
                      </h2>

                      <p className="mt-2 text-sm text-slate-500">
                        {course.department_name || 'Department not specified'}
                      </p>

                      {course.description && (
                        <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-600">
                          {course.description}
                        </p>
                      )}

                      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                        {course.semester && (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap size={15} />
                            {course.semester}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1">
                          <FileText size={15} />
                          {course.resources_count ?? 0} resources
                        </span>
                      </div>

                      <div className="mt-auto flex gap-2 pt-5">
                        <Link
                          to={`/courses/${course.code}`}
                          className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          View Course
                        </Link>

                        {isStudent && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleEnrollment(course)}
                            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                              enrolled
                                ? 'border border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
                                : 'bg-indigo-600 text-white hover:bg-indigo-700'
                            }`}
                          >
                            {busy ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : enrolled ? (
                              <>
                                <X size={16} />
                                Unenroll
                              </>
                            ) : (
                              <>
                                <Plus size={16} />
                                Enroll
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
