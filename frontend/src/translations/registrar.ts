"use client";

import { useCallback } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

const am: Record<string, string> = {
  "Admissions": "ቅበላዎች",
  "Returning Students": "ተመላሽ ተማሪዎች",
  "Loading returning-student requests...": "የተመላሽ ተማሪ ጥያቄዎችን በመጫን ላይ...",
  "No pending returning-student requests.": "በመጠባበቅ ላይ ያሉ የተመላሽ ተማሪ ጥያቄዎች የሉም።",
  "Unable to load returning requests.": "የተመላሽ ተማሪ ጥያቄዎችን መጫን አልተቻለም።",
  "Unable to review request.": "ጥያቄውን መገምገም አልተቻለም።",
  "A Principal reason is required to approve a second or later repeat.": "ሁለተኛውን ወይም ተከታይ ድግግሞሽ ለማጽደቅ የዋና አስተዳዳሪ ምክንያት ያስፈልጋል።",
  "Returning request approved.": "የተመላሽ ተማሪ ጥያቄ ጸድቋል።",
  "Returning request rejected.": "የተመላሽ ተማሪ ጥያቄ ውድቅ ተደርጓል።",
  "Not issued": "አልተሰጠም",
  "PROMOTION": "ማሳደግ",
  "REPEAT": "መድገም",
  "Disciplinary holds (promotion only)": "የዲሲፕሊን እገዳዎች (ማሳደግ ብቻ)",
  "This is a second or later repeat and requires a recorded Principal reason for approval.": "ይህ ሁለተኛው ወይም ተከታይ ድግግሞሽ ሲሆን ለማጽደቅ የዋና አስተዳዳሪ ምክንያት መመዝገብ ያስፈልጋል።",
  "Principal reason required": "የዋና አስተዳዳሪ ምክንያት ያስፈልጋል",
  "Approval/rejection reason": "የማጽደቅ/ውድቅ ምክንያት",
  "Approve": "አጽድቅ",
  "Returning Student": "ተመላሽ ተማሪ",
  "Grade 9 / Transfer": "9ኛ ክፍል / ዝውውር",
  "Load existing student information and documents. Submit a promotion or repeat request for Principal review.": "የተማሪውን ያለውን መረጃና ሰነዶች ያሳዩ። ለዋና አስተዳዳሪ ግምገማ የማሳደግ ወይም የመድገም ጥያቄ ያቅርቡ።",
  "Student not found.": "ተማሪው አልተገኘም።",
  "Unable to load student.": "ተማሪውን መጫን አልተቻለም።",
  "Unable to preview document.": "ሰነዱን በቅድመ እይታ ማየት አልተቻለም።",
  "Unable to submit request.": "ጥያቄውን ማቅረብ አልተቻለም።",
  "Returning-student request submitted for Principal approval.": "የተመላሽ ተማሪ ጥያቄ ለዋና አስተዳዳሪ ማጽደቅ ተልኳል።",
  "Current class": "የአሁኑ ክፍል",
  "Academic year": "የትምህርት ዘመን",
  "Current stream": "የአሁኑ ስትሪም",
  "Eligibility review": "የብቁነት ግምገማ",
  "Overall average": "አጠቃላይ አማካይ",
  "Missing grades": "የጎደሉ ውጤቶች",
  "Failed subjects": "ያልተሳኩ ትምህርቶች",
  "Disciplinary holds": "የዲሲፕሊን እገዳዎች",
  "Attendance": "የመገኘት መጠን",
  "No attendance records": "የመገኘት መዝገብ የለም",
  "Pending fee items (informational)": "በመጠባበቅ ላይ ያሉ ክፍያዎች (መረጃ ብቻ)",
  "Eligibility status": "የብቁነት ሁኔታ",
  "Grades incomplete": "ውጤቶቹ አልተሟሉም",
  "Eligible for promotion": "ለማሳደግ ብቁ ነው",
  "Promotion blocked by disciplinary hold": "ማሳደግ በዲሲፕሊን እገዳ ታግዷል",
  "Repeat eligibility criteria met": "የመድገም ብቁነት መስፈርት ተሟልቷል",
  "An active or pending disciplinary hold blocks promotion only; it does not block an otherwise eligible repeat.": "ንቁ ወይም በመጠባበቅ ላይ ያለ የዲሲፕሊን እገዳ ማሳደግን ብቻ ይከለክላል፤ በሌላ መንገድ ብቁ የሆነ ድግግሞሽን አይከለክልም።",
  "Request": "ጥያቄ",
  "Promote to next grade": "ወደ ቀጣዩ ክፍል አሳድግ",
  "Repeat current grade": "የአሁኑን ክፍል ድገም",
  "Grade 11 stream": "የ11ኛ ክፍል ስትሪም",
  "No linked guardians": "የተገናኙ አሳዳጊዎች የሉም",
  "Stored documents": "የተቀመጡ ሰነዶች",
  "Close preview": "ቅድመ እይታውን ዝጋ",
  "Submit to Principal": "ለዋና አስተዳዳሪ ላክ",
  "An active or pending disciplinary hold blocks promotion and cannot be overridden.": "ንቁ ወይም በመጠባበቅ ላይ ያለ የዲሲፕሊን እገዳ ማሳደግን ይከለክላል፤ ሊሻርም አይችልም።",
  "The student does not meet the pass criteria. Submit a repeat-grade request instead.": "ተማሪው የማለፊያ መስፈርቱን አላሟላም። በምትኩ የመድገም ጥያቄ ያቅርቡ።",
  "Grade 12 students may request a repeat only.": "የ12ኛ ክፍል ተማሪዎች የመድገም ጥያቄ ብቻ ማቅረብ ይችላሉ።",
  "The student meets the promotion criteria and cannot request a repeat of the same grade.": "ተማሪው የማሳደግ መስፈርቱን አሟልቷል፤ ተመሳሳይ ክፍል ለመድገም ጥያቄ ማቅረብ አይችልም።",
  "Only grade 9→10, 10→11, and 11→12 promotions are allowed.": "ከ9ኛ ወደ 10ኛ፣ ከ10ኛ ወደ 11ኛ እና ከ11ኛ ወደ 12ኛ ማሳደግ ብቻ ይፈቀዳል።",
  "Returning requests are supported for grades 9 through 12 only.": "የተመላሽ ተማሪ ጥያቄዎች ከ9ኛ እስከ 12ኛ ክፍል ብቻ ይፈቀዳሉ።",
  "The student’s current grade 11 or 12 stream is missing.": "የተማሪው የአሁኑ የ11ኛ ወይም 12ኛ ክፍል ስትሪም አልተገኘም።",
  "The student account is inactive.": "የተማሪው መለያ ንቁ አይደለም።",
  "The student account is inactive. Contact the System Administrator.": "የተማሪው መለያ ንቁ አይደለም። ከሲስተም አስተዳዳሪ ጋር ይገናኙ።",
  "The student has no current class enrollment.": "ተማሪው በአሁኑ ጊዜ በክፍል አልተመዘገበም።",
  "No student was found with that student ID.": "በዚያ የተማሪ መለያ የተመዘገበ ተማሪ አልተገኘም።",
  "No active subjects are assigned to the student’s current class.": "ለተማሪው የአሁኑ ክፍል ንቁ ትምህርቶች አልተመደቡም።",
  "All required subject final grades for both semesters must be approved before requesting promotion or a repeat.": "የማሳደግ ወይም የመድገም ጥያቄ ከማቅረብ በፊት ለሁለቱም ሴሚስተሮች የሚያስፈልጉ የትምህርት የመጨረሻ ውጤቶች መጽደቅ አለባቸው።",
  "Approval is blocked because required approved semester grades are missing.": "የሚያስፈልጉ የተጸደቁ የሴሚስተር ውጤቶች ስለጎደሉ ማጽደቁ ታግዷል።",
  "The student no longer meets the promotion criteria.": "ተማሪው ከአሁን በኋላ የማሳደግ መስፈርቱን አያሟላም።",
  "A repeat request is allowed only for a student who did not meet the pass criteria and targets the same grade.": "የመድገም ጥያቄ የማለፊያ መስፈርቱን ላላሟላ ተማሪ እና ተመሳሳይ ክፍልን ለሚመርጥ ብቻ ይፈቀዳል።",
  "The student’s current enrollment changed after this request was submitted.": "ይህ ጥያቄ ከቀረበ በኋላ የተማሪው የአሁኑ ምዝገባ ተቀይሯል።",
  "The student’s current academic year changed after this request was submitted.": "ይህ ጥያቄ ከቀረበ በኋላ የተማሪው የአሁኑ የትምህርት ዓመት ተቀይሯል።",
  "No class in the requested grade and academic year has capacity.": "በተጠየቀው ክፍልና የትምህርት ዓመት ቦታ ያለው ክፍል የለም።",
  "Registration for the next academic year is not open.": "ለሚቀጥለው የትምህርት ዓመት ምዝገባ ክፍት አይደለም።",
  "A returning request is already pending for this student and academic year.": "ለዚህ ተማሪና የትምህርት ዓመት የተመላሽ ጥያቄ በመጠባበቅ ላይ አለ።",
  "The grade 11 stream selection is missing or invalid.": "የ11ኛ ክፍል የስትሪም ምርጫ የጎደለ ወይም ትክክል አይደለም።",
  "Preview": "ቅድመ እይታ",
  "Timeline": "የጊዜ ቅደም ተከተል",
  "Principal reason": "የዋና አስተዳዳሪ ምክንያት",
  "Official transcripts": "ኦፊሴላዊ የተማሪ ማስረጃዎች",
  "Student ID": "የተማሪ መለያ",
  "Issue transcript": "ማስረጃ ውሰድ",
  "Transcript issued.": "ማስረጃ ተሰጥቷል።",
  "Unable to issue transcript.": "ማስረጃ መስጠት አልተቻለም።",
  "Select or enter a student ID.": "የተማሪ መለያ ይምረጡ ወይም ያስገቡ።",
  "Revocation reason": "የመሰረዝ ምክንያት",
  "Revoked": "ተሰርዟል",
  "Revoke": "ሰርዝ",
  "Transfers": "ዝውውሮች",
  "Search student": "ተማሪ ፈልግ",
  "Request Principal override": "የዋና አስተዳዳሪ ምርጫ ጠይቅ",
  "Principal override reason": "የዋና አስተዳዳሪ ምርጫ ምክንያት",
  "No clearance blockers.": "ምንም እገዳ የለም።",
  "Destination school": "የመድረሻ ትምህርት ቤት",
  "Transfer reason": "የዝውውር ምክንያት",
  "Complete transfer": "ዝውውር አጠናቅቅ",
  "Student transfer completed.": "የተማሪ ዝውውር ተጠናቋል።",
  "Transfer history": "የዝውውር ታሪክ",
  "Download certificate": "ሰርተፍኬት አውርድ",
  "Unassigned": "ያልተመደቡ",
  "Search by name, student number, or guardian": "በስም፣ በተማሪ ቁጥር ወይም በአሳዳጊ ይፈልጉ",
  "Unenrollment reason": "የመውጣት ምክንያት",
  "A reason is required.": "ምክንያት ያስፈልጋል።",
  "This will unenroll the student and keep all academic and financial history. The parent accounts will remain unchanged.": "ይህ ተማሪውን ይወጣዋል፤ ሁሉም አካዳሚክ እና የፋይናንስ ታሪክ ይቆያል። የወላጅ መለያዎች አይለወጡም።",
  "Dashboard": "ዳሽቦርድ",
  "New Registration": "አዲስ ምዝገባ",
  "Applications": "ማመልከቻዎች",
  "Students by Class": "ተማሪዎች በክፍል",
  "Registrar Panel": "የሬጅስትራር ፓነል",
  "Only principals and registrars can create admission applications.": "ማመልከቻ መፍጠር የሚችሉት ዋና አስተዳዳሪዎች እና ሬጅስትራሮች ብቻ ናቸው።",
  "Only a principal can approve or reject applications.": "ማመልከቻዎችን ማጽደቅ ወይም ውድቅ ማድረግ የሚችለው ዋና አስተዳዳሪ ብቻ ነው።",
  "Sign out": "ውጣ",
  "student(s) not assigned to a class": "ተማሪ(ዎች) ወደ ክፍል አልተመደቡም",
  "Registrar": "ሬጅስትራር",
  "REGISTRAR": "ሬጅስትራር",
  "STUDENT": "ተማሪ",
  "PARENT": "ወላጅ",
  "MALE": "ወንድ",
  "FEMALE": "ሴት",
  "Students": "ተማሪዎች",
  "student": "ተማሪ",
  "students": "ተማሪዎች",
  "Registrar Dashboard": "የሬጅስትራር ዳሽቦርድ",
  "Student admission management overview.": "የተማሪ ቅበላ አስተዳደር አጠቃላይ እይታ።",
  "Total Applications": "ጠቅላላ ማመልከቻዎች",
  "Pending Approval": "ማጽደቅ በመጠባበቅ ላይ",
  "PENDING APPROVAL": "ማጽደቅ በመጠባበቅ ላይ",
  "PENDING": "በመጠባበቅ ላይ",
  "VERIFIED": "ተረጋግጧል",
  "CORRECTION REQUIRED": "ማስተካከያ ያስፈልጋል",
  "ACTIVE": "ንቁ",
  "SUSPENDED": "ታግዷል",
  "INCOMPLETE": "ያልተጠናቀቀ",
  "REJECTED": "ውድቅ ተደርጓል",
  "Approved": "ጸድቋል",
  "Approved / Active": "ጸድቋል / ንቁ",
  "Incomplete": "ያልተጠናቀቀ",
  "Rejected": "ውድቅ ተደርጓል",
  "Recent Applications": "የቅርብ ጊዜ ማመልከቻዎች",
  "View all": "ሁሉንም ይመልከቱ",
  "No applications yet.": "እስካሁን ማመልከቻ የለም።",
  "Quick Actions": "ፈጣን እርምጃዎች",
  "Student registration is open": "የተማሪ ምዝገባ ክፍት ነው",
  "Student registration is closed": "የተማሪ ምዝገባ ተዘግቷል",
  "New Student Registration": "አዲስ የተማሪ ምዝገባ",
  "Registration Closed": "ምዝገባ ተዘግቷል",
  "Review Applications": "ማመልከቻዎችን ይገምግሙ",
  "Access Restricted": "መዳረሻ ተገድቧል",
  "Student admission registration is restricted to principal and registrar accounts.": "የተማሪ ቅበላ ምዝገባ ለዋና አስተዳዳሪ እና ለሬጅስትራር መለያዎች ብቻ የተፈቀደ ነው።",
  "Go to sign in": "ወደ መግቢያ ይሂዱ",
  "Checking registration status...": "የምዝገባ ሁኔታን በመፈተሽ ላይ...",
  "Unable to check registration status.": "የምዝገባ ሁኔታን ማረጋገጥ አልተቻለም።",
  "Registration closed": "ምዝገባ ተዘግቷል",
  "The principal has closed student registration. Existing applications can still be viewed and processed.": "ዋና ርዕሰ መምህሩ የተማሪ ምዝገባን ዘግተዋል። ያሉትን ማመልከቻዎች ማየትና ማስኬድ ይቻላል።",
  "View existing applications": "ያሉትን ማመልከቻዎች ይመልከቱ",
  "Admission Applications": "የቅበላ ማመልከቻዎች",
  "Review registrations, verify documents, and approve admissions.": "ምዝገባዎችን ይገምግሙ፣ ሰነዶችን ያረጋግጡ እና ቅበላዎችን ያጽድቁ።",
  "Review registrations and manage applications.": "ምዝገባዎችን እና ማመልከቻዎችን ያስተዳድሩ።",
  "Transfer students may enter Grades 10–12 only. For Grade 9, use New Admission.": "የዝውውር ተማሪዎች 10ኛ–12ኛ ክፍል ብቻ መግባት ይችላሉ። ለ9ኛ ክፍል አዲስ ቅበላን ይጠቀሙ።",
  "Grade 9 is only available for New Admission. Please choose New Admission instead of Transfer.": "9ኛ ክፍል ለአዲስ ቅበላ ብቻ ነው። ከዝውውር ይልቅ አዲስ ቅበላን ይምረጡ።",
  "For Grade 11, stream selection is required, including for direct Transfers (max 40 per class).": "ለ11ኛ ክፍል የስትሪም ምርጫ አስፈላጊ ነው፤ ቀጥታ ዝውውርንም ይመለከታል (በክፍል ከፍተኛው 40 ተማሪዎች)።",
  "New Application": "አዲስ ማመልከቻ",
  "Search name, application #, email...": "በስም፣ በማመልከቻ ቁጥር ወይም በኢሜይል ይፈልጉ...",
  "All statuses": "ሁሉም ሁኔታዎች",
  "All admission types": "ሁሉም የቅበላ ዓይነቶች",
  "Refresh": "አድስ",
  "Loading applications...": "ማመልከቻዎችን በመጫን ላይ...",
  "No applications found.": "ማመልከቻ አልተገኘም።",
  "Application": "ማመልከቻ",
  "Student": "ተማሪ",
  "Class": "ክፍል",
  "Parent": "ወላጅ",
  "Type": "ዓይነት",
  "Docs": "ሰነዶች",
  "Status": "ሁኔታ",
  "Review": "ገምግም",
  "Loading...": "በመጫን ላይ...",
  "Name:": "ስም፦",
  "Student #:": "የተማሪ ቁጥር፦",
  "Gender / DOB:": "ጾታ / የትውልድ ቀን፦",
  "Email:": "ኢሜይል፦",
  "Address:": "አድራሻ፦",
  "Emergency:": "የአደጋ ጊዜ ተጠሪ፦",
  "Parents / Guardians": "ወላጆች / አሳዳጊዎች",
  "Primary": "ዋና",
  "Previous Academic Records": "የቀድሞ የትምህርት መዝገቦች",
  "Documents": "ሰነዶች",
  "Upload document": "ሰነድ ጫን",
  "Uploading...": "በመጫን ላይ...",
  "No documents uploaded yet.": "እስካሁን ሰነድ አልተጫነም።",
  "Download": "አውርድ",
  "Comment (required for reject/correction)": "አስተያየት (ለውድቅ/ማስተካከያ ያስፈልጋል)",
  "Verify": "አረጋግጥ",
  "Reject": "ውድቅ አድርግ",
  "Correction": "ማስተካከያ",
  "Generate ID Card": "መታወቂያ አዘጋጅ",
  "Approve admission": "ቅበላን አጽድቅ",
  "Request information": "ተጨማሪ መረጃ ጠይቅ",
  "Student ID Card": "የተማሪ መታወቂያ",
  "Close": "ዝጋ",
  "Print / Save PDF": "አትም / PDF አስቀምጥ",
  "Print Card": "መታወቂያውን አትም",
  "Approve admission?": "ቅበላውን ያጽድቁ?",
  "Reject application?": "ማመልከቻውን ውድቅ ያድርጉ?",
  "Request more information": "ተጨማሪ መረጃ ይጠይቁ",
  "Approve & activate": "አጽድቅ እና አንቃ",
  "This will activate the student account for": "ይህ የተማሪውን መለያ ያነቃል",
  "and mark application": "እና ማመልከቻውን",
  "as ACTIVE.": "እንደ ንቁ ያደርጋል።",
  "Reject application": "ማመልከቻውን ውድቅ አድርግ",
  "The student account will remain inactive. A reason is required and will be recorded.": "የተማሪው መለያ ንቁ አይሆንም። ምክንያት ያስፈልጋል እና ይመዘገባል።",
  "The application will be moved back to INCOMPLETE until the missing information is provided.": "የጎደለው መረጃ እስኪቀርብ ድረስ ማመልከቻው ወደ ያልተጠናቀቀ ሁኔታ ይመለሳል።",
  "Send request": "ጥያቄውን ላክ",
  "Rejection reason": "የውድቅ ምክንያት",
  "Information needed": "የሚያስፈልግ መረጃ",
  "e.g. Documents are incomplete or unreadable...": "ምሳሌ፦ ሰነዶቹ ያልተሟሉ ወይም ሊነበቡ የማይችሉ ናቸው...",
  "e.g. Please provide a clearer copy of the birth certificate...": "ምሳሌ፦ የልደት ሰርተፍኬቱን ግልጽ የሆነ ቅጂ ያቅርቡ...",
  "Student will be able to sign in immediately after approval.": "ከጸደቀ በኋላ ተማሪው ወዲያውኑ መግባት ይችላል።",
  "Cancel": "ሰርዝ",
  "Processing...": "በማስኬድ ላይ...",
  "Action failed.": "እርምጃው አልተሳካም።",
  "Document update failed.": "የሰነድ ማዘመን አልተሳካም።",
  "Upload failed.": "መጫን አልተሳካም።",
  "Failed to load applications.": "ማመልከቻዎችን መጫን አልተሳካም።",
  "Failed to load application.": "ማመልከቻውን መጫን አልተሳካም።",
  "A rejection reason is required.": "የውድቅ ምክንያት ያስፈልጋል።",
  "Please describe the information needed.": "የሚያስፈልገውን መረጃ ይግለጹ።",
  "Credentials resent successfully.": "የመግቢያ መረጃዎች እንደገና ተልከዋል።",
  "Resend credentials": "የመግቢያ መረጃዎችን እንደገና ላክ",
  "Some credential emails could not be sent.": "አንዳንድ የመግቢያ መረጃ ኢሜይሎች መላክ አልተቻለም።",
  "Some credential emails failed:": "አንዳንድ የመግቢያ ኢሜይሎች አልተሳኩም፦",
  "email unavailable": "ኢሜይል የለም",
  "Delivery failed": "መላክ አልተሳካም",
  "Email service is not configured.": "የኢሜይል አገልግሎቱ አልተዋቀረም።",
  "SMTP is not configured": "SMTP አልተዋቀረም።",
  "This email's domain cannot receive mail. Please check the address.": "የዚህ ኢሜይል ዶሜይን ኢሜይል መቀበል አይችልም። አድራሻውን ያረጋግጡ።",
  "Credential email could not be delivered.": "የመግቢያ ኢሜይሉን ማድረስ አልተቻለም።",
  "Admission approval email could not be delivered.": "የቅበላ ማጽደቂያ ኢሜይሉን ማድረስ አልተቻለም።",
  "Mail server rejected recipient address.": "የኢሜይል ሰርቨሩ የተቀባዩን አድራሻ አልተቀበለም።",
  "Student email must be a valid email address.": "የተማሪ ኢሜይል ትክክለኛ የኢሜይል አድራሻ መሆን አለበት።",
  "Each guardian email must be a valid email address.": "የእያንዳንዱ አሳዳጊ ኢሜይል ትክክለኛ የኢሜይል አድራሻ መሆን አለበት።",
  "A SENT email status means the mail server accepted the message; it does not confirm inbox delivery. If login details do not arrive, report it below.": "የኢሜይል ሁኔታው SENT ማለት የመልእክቱን መቀበል የኢሜይል ሰርቨሩ አረጋግጧል ማለት ነው፤ ወደ ገቢ መልእክቶች መድረሱን ግን አያረጋግጥም። የመግቢያ መረጃው ካልደረሰ ከታች ሪፖርት ያድርጉ።",
  "Application submitted": "ማመልከቻው ተልኳል",
  "is pending review.": "ግምገማ በመጠባበቅ ላይ ነው።",
  "document(s) uploaded": "ሰነድ(ዶች) ተጭነዋል",
  "failed — re-upload from the admin panel": "አልተሳኩም — ከአስተዳደር ፓነሉ እንደገና ይጫኑ",
  "Student photo failed to upload — re-upload it from the application detail.": "የተማሪው ፎቶ መጫን አልተሳካም — ከማመልከቻው ዝርዝር እንደገና ይጫኑ።",
  "Register another student": "ሌላ ተማሪ ይመዝግቡ",
  "Student Admission Registration": "የተማሪ ቅበላ ምዝገባ",
  "Personal": "የግል መረጃ",
  "Academic": "የትምህርት መረጃ",
  "Guardian": "አሳዳጊ",
  "Contact": "የመገናኛ መረጃ",
  "Previous": "ቀዳሚ",
  "Next": "ቀጣይ",
  "Submit application": "ማመልከቻ አስገባ",
  "Submitting application...": "ማመልከቻ በማስገባት ላይ...",
  "Submitting...": "በማስገባት ላይ...",
  "Uploading documents...": "ሰነዶችን በመጫን ላይ...",
  "Uploading": "በመጫን ላይ",
  "Resending...": "እንደገና በመላክ ላይ...",
  "At least one guardian needs an email or phone number so their account can be created.": "መለያ ለመፍጠር ቢያንስ ለአንድ አሳዳጊ ኢሜይል ወይም ስልክ ያስፈልጋል።",
  "Transfer students must upload a Transfer Certificate.": "የዝውውር ተማሪዎች የዝውውር ሰርተፍኬት መጫን አለባቸው።",
  "Transfer students must upload a Previous Academic Certificate.": "የዝውውር ተማሪዎች የቀድሞ የትምህርት ሰርተፍኬት መጫን አለባቸው።",
  "The Birth Certificate is required.": "የልደት ሰርተፍኬት ያስፈልጋል።",
  "Last year's Transcript is required.": "የያለፈው ዓመት ውጤት ማስረጃ ያስፈልጋል።",
  "You must accept the declaration to submit.": "ለማስገባት መግለጫውን መቀበል አለብዎት።",
  "Submission failed.": "ማስገባት አልተሳካም።",
  "The draft could not be submitted.": "ረቂቁን ማስገባት አልተቻለም።",
  "One or more documents failed to upload. Retry uploads from the application detail; the draft remains incomplete.": "አንድ ወይም ከዚያ በላይ ሰነዶች መጫን አልተሳካም። ከማመልከቻው ዝርዝር እንደገና ይጫኑ፤ ረቂቁ ያልተጠናቀቀ ሆኖ ይቆያል።",
  "Network error. Please try again.": "የኔትወርክ ስህተት። እባክዎ እንደገና ይሞክሩ።",
  "Step": "ደረጃ",
  "of": "ከ",
  "Student photo": "የተማሪ ፎቶ",
  "Student photo preview": "የተማሪ ፎቶ ቅድመ እይታ",
  "Change photo": "ፎቶ ቀይር",
  "Choose photo": "ፎቶ ምረጥ",
  "Remove": "አስወግድ",
  "JPG, PNG or WEBP — smaller than 5 MB. Passport-style photo recommended.": "JPG፣ PNG ወይም WEBP — ከ5 MB ያነሰ። የፓስፖርት መጠን ፎቶ ይመከራል።",
  "Select": "ይምረጡ",
  "Male": "ወንድ",
  "Female": "ሴት",
  "First name *": "የመጀመሪያ ስም *",
  "Middle name": "የአባት ስም",
  "Middle name *": "የአባት ስም *",
  "Last name *": "የአያት ስም *",
  "Gender *": "ጾታ *",
  "Date of birth *": "የትውልድ ቀን *",
  "Place of birth": "የትውልድ ቦታ",
  "Student phone": "የተማሪ ስልክ",
  "Student email *": "የተማሪ ኢሜይል *",
  "Grade level *": "የክፍል ደረጃ *",
  "Select grade": "ክፍል ይምረጡ",
  "Grade": "ክፍል",
  "Stream *": "የትምህርት ዘርፍ *",
  "Select stream": "ዘርፍ ይምረጡ",
  "Natural Science": "ተፈጥሮ ሳይንስ",
  "Social Science": "ማህበራዊ ሳይንስ",
  "Students are placed in separate Natural / Social Science classes (max 40 per class).": "ተማሪዎች በተፈጥሮ / ማህበራዊ ሳይንስ በተለያዩ ክፍሎች ይመደባሉ (በክፍል ከፍተኛው 40)።",
  "Admission type *": "የቅበላ ዓይነት *",
  "Previous school name": "የቀድሞ ትምህርት ቤት ስም",
  "Previous grade": "የቀድሞ ክፍል",
  "Previous academic year": "የቀድሞ የትምህርት ዓመት",
  "Transfer date": "የዝውውር ቀን",
  "New Admission": "አዲስ ቅበላ",
  "Transfer Student": "የዝውውር ተማሪ",
  "Search for an existing parent account first — if found, selecting it links this student to the same account (one parent, multiple children). Otherwise a new account is created.": "መጀመሪያ ያለውን የወላጅ መለያ ይፈልጉ፤ ካገኙት ይህን ተማሪ ከዚያው መለያ ጋር ያገናኛል (አንድ ወላጅ፣ ብዙ ልጆች)። ካልተገኘ አዲስ መለያ ይፈጠራል።",
  "Search by name, email, or phone": "በስም፣ በኢሜይል ወይም በስልክ ይፈልጉ",
  "Search": "ፈልግ",
  "child": "ልጅ",
  "children": "ልጆች",
  "— use this account": "— ይህን መለያ ይጠቀሙ",
  "(primary)": "(ዋና)",
  "Existing name reference:": "ያለው የስም ማጣቀሻ፦",
  "Fill all three name fields below.": "ከታች ያሉትን ሶስቱንም የስም መስኮች ይሙሉ።",
  "Relationship *": "ዝምድና *",
  "Email *": "ኢሜይል *",
  "Phone": "ስልክ",
  "Father": "አባት",
  "Mother": "እናት",
  "+ Add another guardian": "+ ሌላ አሳዳጊ ጨምር",
  "Home address": "የቤት አድራሻ",
  "Emergency contact first name *": "የአደጋ ጊዜ ተጠሪ የመጀመሪያ ስም *",
  "Emergency contact middle name *": "የአደጋ ጊዜ ተጠሪ የአባት ስም *",
  "Emergency contact last name *": "የአደጋ ጊዜ ተጠሪ የአያት ስም *",
  "Emergency contact phone": "የአደጋ ጊዜ ተጠሪ ስልክ",
  "A temporary password will be generated and emailed to the student and guardian accounts.": "ጊዜያዊ የይለፍ ቃል ተፈጥሮ ለተማሪውና ለአሳዳጊዎቹ በኢሜይል ይላካል።",
  "Documents are uploaded after the application is created. The birth certificate is required; transfer students also need a transfer certificate and previous academic certificate.": "ማመልከቻው ከተፈጠረ በኋላ ሰነዶች ይጫናሉ። የልደት ሰርተፍኬት ያስፈልጋል፤ የዝውውር ተማሪዎች የዝውውር ሰርተፍኬትና የቀድሞ የትምህርት ሰርተፍኬትም ያስፈልጋቸዋል።",
  "No contact info": "የመገናኛ መረጃ የለም",
  "Photo:": "ፎቶ፦",
  "Guardians": "አሳዳጊዎች",
  "No documents staged — upload them after submission from the application detail.": "ሰነድ አልተዘጋጀም — ካስገቡ በኋላ ከማመልከቻው ዝርዝር ይጫኑ።",
  "I confirm that the information and documents provided are accurate and belong to the registered student.": "የቀረበው መረጃና ሰነዶች ትክክለኛ እንደሆኑና ለተመዘገበው ተማሪ እንደሚመለከቱ አረጋግጣለሁ።",
  "Only PDF, JPG, JPEG, PNG files are allowed.": "PDF፣ JPG፣ JPEG ወይም PNG ፋይሎች ብቻ ይፈቀዳሉ።",
  "File must be smaller than 15 MB.": "ፋይሉ ከ15 MB ያነሰ መሆን አለበት።",
  "PDF, JPG, PNG — smaller than 15 MB": "PDF፣ JPG፣ PNG — ከ15 MB ያነሰ",
  "Remove file": "ፋይሉን አስወግድ",
  "Choose file": "ፋይል ምረጥ",
  "Birth Certificate": "የልደት ሰርተፍኬት",
  "Previous Academic Certificate / Report Card": "የቀድሞ የትምህርት ሰርተፍኬት / ውጤት ማስረጃ",
  "Last Year's Transcript": "የያለፈው ዓመት ውጤት ማስረጃ",
  "Transfer Certificate": "የዝውውር ሰርተፍኬት",
  "Additional Supporting Document": "ተጨማሪ ደጋፊ ሰነድ",
  "Previous Certificate": "የቀድሞ ሰርተፍኬት",
  "Transcript": "ውጤት ማስረጃ",
  "Other Document": "ሌላ ሰነድ",
  "Returning": "ተመላሽ",
  "Edit Student": "ተማሪን አርትዕ",
  "Student Number": "የተማሪ ቁጥር",
  "Full Name": "ሙሉ ስም",
  "Email": "ኢሜይል",
  "Gender": "ጾታ",
  "Grade Level": "የክፍል ደረጃ",
  "Save Changes": "ለውጦችን አስቀምጥ",
  "Saving...": "በማስቀመጥ ላይ...",
  "#": "ቁ.",
  "Actions": "እርምጃዎች",
  "Edit": "አርትዕ",
  "ID Card": "መታወቂያ",
  "Deleting...": "በመሰረዝ ላይ...",
  "Delete": "ሰርዝ",
  "No students enrolled in this class.": "በዚህ ክፍል የተመዘገበ ተማሪ የለም።",
  "Delete student?": "ተማሪውን ይሰርዙ?",
  "This will permanently remove the student record and their login account. This action cannot be undone.": "ይህ የተማሪውን መዝገብና የመግቢያ መለያውን በቋሚነት ያስወግዳል። ይህ እርምጃ መቀልበስ አይቻልም።",
  "Delete permanently": "በቋሚነት ሰርዝ",
  "Back": "ተመለስ",
  "Class Students": "የክፍል ተማሪዎች",
  "Select a class from the sidebar": "ከጎን ምናሌው ክፍል ይምረጡ",
  "No class selected.": "ክፍል አልተመረጠም።",
  "Failed to load class students.": "የክፍሉን ተማሪዎች መጫን አልተሳካም።",
  "Please correct the highlighted fields.": "እባክዎ ምልክት የተደረገባቸውን መስኮች ያስተካክሉ።",
  "Failed to update student.": "ተማሪውን ማዘመን አልተሳካም።",
  "Failed to delete student.": "ተማሪውን መሰረዝ አልተሳካም።",
  "The student record has been removed.": "የተማሪው መዝገብ ተወግዷል።",
  "Date of Issue": "የተሰጠበት ቀን",
  "Name missing": "ስም የለም",
  "Phone missing": "ስልክ የለም",
  "Photo": "ፎቶ",
  "Student ID QR code": "የተማሪ መታወቂያ QR ኮድ",
  "ID NO": "መታወቂያ ቁጥር",
  "Ethiopian Flag": "የኢትዮጵያ ባንዲራ",
  "Photo must be a JPG, JPEG, PNG, or WEBP image.": "ፎቶው JPG፣ JPEG፣ PNG ወይም WEBP ቅርጸት መሆን አለበት።",
  "Photo must be smaller than 5 MB.": "ፎቶው ከ5 MB ያነሰ መሆን አለበት።",
  "Date of birth cannot be in the future.": "የትውልድ ቀን ወደፊት ሊሆን አይችልም።",
  "Date of birth year must be after 1900.": "የትውልድ ዓመት ከ1900 በኋላ መሆን አለበት።",
  "Student must be at least 14 years old on the registration date.": "ተማሪው በምዝገባ ቀን ቢያንስ 14 ዓመት መሆን አለበት።",
  "Emergency contact name is required.": "የአደጋ ጊዜ ተጠሪ ስም ያስፈልጋል።",
  "Emergency contact name must be 2 to 50 characters.": "የአደጋ ጊዜ ተጠሪ ስም ከ2 እስከ 50 ቁምፊዎች መሆን አለበት።",
  "Emergency contact name may use only Latin or Ethiopic letters, spaces, apostrophes, or hyphens.": "የአደጋ ጊዜ ተጠሪ ስም የላቲን ወይም የኢትዮጵያ ፊደላትን፣ ክፍተትን፣ አፖስትሮፍን ወይም ሰረዝን ብቻ መጠቀም ይችላል።",
  "Yekatit 25/67 is not a valid previous school.": "የካቲት 25/67 ትክክለኛ የቀድሞ ትምህርት ቤት አይደለም።",
  "Student full name must differ from every guardian full name.": "የተማሪው ሙሉ ስም ከእያንዳንዱ አሳዳጊ ሙሉ ስም የተለየ መሆን አለበት።",
  "Student full name must be different from every guardian full name.": "የተማሪው ሙሉ ስም ከእያንዳንዱ አሳዳጊ ሙሉ ስም የተለየ መሆን አለበት።",
  "Nationality is no longer collected during registration.": "በምዝገባ ወቅት ዜግነት ከአሁን በኋላ አይጠየቅም።",
  "Student email must be different from guardian emails.": "የተማሪው ኢሜይል ከአሳዳጊዎች ኢሜይል የተለየ መሆን አለበት።",
  "Guardian emails must be unique.": "የአሳዳጊዎች ኢሜይሎች ልዩ መሆን አለባቸው።",
  "use this account": "ይህን መለያ ይጠቀሙ",
};

const validationLabels: Record<string, string> = {
  "This field": "ይህ መስክ",
  "First name": "የመጀመሪያ ስም",
  "Middle name": "የአባት ስም",
  "Last name": "የአያት ስም",
  "Gender": "ጾታ",
  "Date of birth": "የትውልድ ቀን",
  "Student phone": "የተማሪ ስልክ",
  "Student email": "የተማሪ ኢሜይል",
  "Grade level": "የክፍል ደረጃ",
  "Stream": "የትምህርት ዘርፍ",
  "Admission type": "የቅበላ ዓይነት",
  "Previous school name": "የቀድሞ ትምህርት ቤት ስም",
  "Transfer date": "የዝውውር ቀን",
  "Emergency contact phone": "የአደጋ ጊዜ ተጠሪ ስልክ",
  "Guardian first name": "የአሳዳጊ የመጀመሪያ ስም",
  "Guardian middle name": "የአሳዳጊ የአባት ስም",
  "Guardian last name": "የአሳዳጊ የአያት ስም",
  "Relationship": "ዝምድና",
  "Guardian email": "የአሳዳጊ ኢሜይል",
  "Guardian phone": "የአሳዳጊ ስልክ",
  "Student number": "የተማሪ ቁጥር",
  "Full name": "ሙሉ ስም",
  "Phone": "ስልክ",
  "Date": "ቀን",
};

function translateValidation(message: string): string | undefined {
  let match = message.match(/^(.+) is required\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ያስፈልጋል።`;

  match = message.match(/^(.+) must be a valid email address\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ትክክለኛ የኢሜይል አድራሻ መሆን አለበት።`;

  match = message.match(/^(.+) must be a valid phone number \(e\.g\. \+251912345678 or 0912345678\)\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ትክክለኛ የስልክ ቁጥር መሆን አለበት (ምሳሌ፦ +251912345678)።`;

  match = message.match(/^(.+) must be at least (\d+) characters\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ቢያንስ ${match[2]} ቁምፊዎች መሆን አለበት።`;

  match = message.match(/^(.+) must be at most (\d+) characters\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ከ${match[2]} ቁምፊዎች መብለጥ የለበትም።`;

  match = message.match(/^(.+) must be a valid number\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ትክክለኛ ቁጥር መሆን አለበት።`;

  match = message.match(/^(.+) must be a whole number\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ሙሉ ቁጥር መሆን አለበት።`;

  match = message.match(/^(.+) must be at least (\d+)\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ቢያንስ ${match[2]} መሆን አለበት።`;

  match = message.match(/^(.+) must be at most (\d+)\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ከ${match[2]} መብለጥ የለበትም።`;

  match = message.match(/^(.+) has an invalid selection\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} የተሳሳተ ምርጫ አለው።`;

  match = message.match(/^(.+) must be a valid date\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ትክክለኛ ቀን መሆን አለበት።`;

  match = message.match(/^(.+) may only contain letters, spaces, and basic punctuation\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ፊደላት፣ ክፍተት እና መሰረታዊ ሥርዓተ-ነጥቦችን ብቻ መያዝ አለበት።`;

  match = message.match(/^(.+) must not contain numbers\.$/);
  if (match) return `${validationLabels[match[1]] || match[1]} ቁጥሮችን መያዝ የለበትም።`;

  return undefined;
}

export function translateRegistrarText(message: string, language: "en" | "am"): string {
  if (language === "en") return message;
  const recipientRejected = message.match(/^Mail server rejected recipient address: (.+)$/);
  if (recipientRejected) return `የኢሜይል ሰርቨሩ የተቀባዩን አድራሻ አልተቀበለም፦ ${recipientRejected[1]}`;
  const domainRejected = message.match(/^(Student email|Guardian email)(?: \(([^)]+)\))?: This email's domain cannot receive mail\. Please check the address\.$/);
  if (domainRejected) {
    const label = domainRejected[1] === "Student email" ? "የተማሪ ኢሜይል" : "የአሳዳጊ ኢሜይል";
    const address = domainRejected[2] ? ` (${domainRejected[2]})` : "";
    return `${label}${address}፦ ${am["This email's domain cannot receive mail. Please check the address."]}`;
  }
  const timeoutError = message.match(/^Mail server connection timed out(?: \((.+)\))?\. Check SMTP availability and retry\.$/);
  if (timeoutError) {
    const detail = timeoutError[1] ? ` (${timeoutError[1]})` : "";
    return `የኢሜይል ሰርቨር ግንኙነት ጊዜ አልፎበታል። የSMTP አገልግሎቱን ያረጋግጡ እና እንደገና ይሞክሩ${detail}።`;
  }
  const connectionError = message.match(/^Could not connect to the mail server(?: \((.+)\))?\. Check the SMTP host and port, then retry\.$/);
  if (connectionError) {
    const detail = connectionError[1] ? ` (${connectionError[1]})` : "";
    return `ከኢሜይል ሰርቨሩ ጋር መገናኘት አልተቻለም። የSMTP አስተናጋጅና ፖርትን ያረጋግጡ እና እንደገና ይሞክሩ${detail}።`;
  }
  const authError = message.match(/^SMTP authentication failed(?: \((.+)\))?\. Check the configured SMTP credentials, then retry\.$/);
  if (authError) {
    const detail = authError[1] ? ` (${authError[1]})` : "";
    return `የSMTP ማረጋገጫ አልተሳካም። የተዋቀሩትን የSMTP መረጃዎች ያረጋግጡ እና እንደገና ይሞክሩ${detail}።`;
  }
  const fileTypeError = message.match(/^(.+): only PDF, JPG, JPEG, PNG allowed\.$/);
  if (fileTypeError) return `${am[fileTypeError[1]] || fileTypeError[1]}፦ PDF፣ JPG፣ JPEG ወይም PNG ብቻ ይፈቀዳሉ።`;
  const fileSizeError = message.match(/^(.+): file must be smaller than 15 MB\.$/);
  if (fileSizeError) return `${am[fileSizeError[1]] || fileSizeError[1]}፦ ፋይሉ ከ15 MB ያነሰ መሆን አለበት።`;
  const removed = message.match(/^(.+) has been removed\.$/);
  if (removed) return `${removed[1]} ተወግዷል።`;
  const unassigned = message.match(/^(\d+) student\(s\) not assigned to a class$/);
  if (unassigned) return `${unassigned[1]} ተማሪ(ዎች) ወደ ክፍል አልተመደቡም`;
  const failedCredentials = message.match(/^Some credential emails failed: (.+)$/);
  if (failedCredentials) {
    const recipients = failedCredentials[1]
      .replace(/\bSTUDENT\b/g, "ተማሪ")
      .replace(/\bPARENT\b/g, "ወላጅ");
    return `አንዳንድ የመግቢያ ኢሜይሎች አልተሳኩም፦ ${recipients}`;
  }
  const approvalDescription = message.match(/^This will activate the student account for (.+) and mark application (.+) as ACTIVE\.$/);
  if (approvalDescription) return `ይህ የ${approvalDescription[1]} መለያን ያነቃል እና ማመልከቻ ${approvalDescription[2]}ን እንደ ንቁ ያደርጋል።`;
  return am[message] || translateValidation(message) || message;
}

export function useRegistrarTranslation() {
  const { language } = useLanguage();
  return useCallback((message: string) => translateRegistrarText(message, language), [language]);
}
