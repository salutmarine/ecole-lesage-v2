import * as adminAgendaExport from './api/admin/agenda/export/route.js'
import * as adminAvailableSlots from './api/admin/available-slots/route.js'
import * as adminCourses from './api/admin/courses/route.js'
import * as adminDashboard from './api/admin/dashboard/route.js'
import * as adminEntitlements from './api/admin/entitlements/route.js'
import * as adminInsights from './api/admin/insights/route.js'
import * as adminSlots from './api/admin/slots/route.js'
import * as adminStudentAttendance from './api/admin/students/attendance/route.js'
import * as adminStudents from './api/admin/students/route.js'
import * as adminTeachers from './api/admin/teachers/route.js'
import * as authDemo from './api/auth/demo/route.js'
import * as authLogout from './api/auth/logout/route.js'
import * as authSession from './api/auth/session/route.js'
import * as bookingAvailableSlots from './api/bookings/available-slots/route.js'
import * as bookings from './api/bookings/route.js'
import * as reminders from './api/cron/reminders/route.js'
import * as slots from './api/slots/route.js'
import * as studentDashboard from './api/student/dashboard/route.js'
import * as teacherAssignments from './api/teacher/assignments/route.js'
import * as teacherAttendance from './api/teacher/attendance/route.js'
import * as teacherSessions from './api/teacher/sessions/route.js'
import * as teacherStudentNotes from './api/teacher/student-notes/route.js'
import * as wooCommerceWebhook from './api/webhooks/woocommerce/route.js'

type Handler = (request: Request) => Promise<Response>

export const routes = new Map<string, Partial<Record<string, Handler>>>([
    ['/api/admin/agenda/export', adminAgendaExport],
    ['/api/admin/available-slots', adminAvailableSlots],
    ['/api/admin/courses', adminCourses],
    ['/api/admin/dashboard', adminDashboard],
    ['/api/admin/entitlements', adminEntitlements],
    ['/api/admin/insights', adminInsights],
    ['/api/admin/slots', adminSlots],
    ['/api/admin/students/attendance', adminStudentAttendance],
    ['/api/admin/students', adminStudents],
    ['/api/admin/teachers', adminTeachers],
    ['/api/auth/demo', authDemo],
    ['/api/auth/logout', authLogout],
    ['/api/auth/session', authSession],
    ['/api/bookings/available-slots', bookingAvailableSlots],
    ['/api/bookings', bookings],
    ['/api/cron/reminders', reminders],
    ['/api/slots', slots],
    ['/api/student/dashboard', studentDashboard],
    ['/api/teacher/assignments', teacherAssignments],
    ['/api/teacher/attendance', teacherAttendance],
    ['/api/teacher/sessions', teacherSessions],
    ['/api/teacher/student-notes', teacherStudentNotes],
    ['/api/webhooks/woocommerce', wooCommerceWebhook],
])
