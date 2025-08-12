// controller/schedule.controller.js
import Schedule from '../model/schedule.model.js';
import Teacher from '../model/teacher.model.js';
import Speciality from '../model/speciality.model.js';
import Department from '../model/department.model.js';
import Room from '../model/room.model.js';
import Register from '../model/register.model.js';
import jwt from 'jsonwebtoken';

// Token və admin yoxlaması
const checkAdminAuth = async (token) => {
  try {
    if (!token) {
      return { success: false, message: 'Token tapılmadı' };
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    const currentUser = await Register.findById(decoded.id);

    if (!currentUser) {
      return { success: false, message: 'İstifadəçi tapılmadı' };
    }

    if (!currentUser.isAdmin && !currentUser.isSuperAdmin) {
      return { success: false, message: 'Yalnız admin və ya superadmin bu funksiyaları edə bilər' };
    }

    return { success: true, user: currentUser };
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return { success: false, message: 'Yanlış token' };
    }
    return { success: false, message: 'Server xətası' };
  }
};

// Token və superadmin yoxlaması
const checkSuperAdminAuth = async (token) => {
  try {
    if (!token) {
      return { success: false, message: 'Token tapılmadı' };
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    const currentUser = await Register.findById(decoded.id);

    if (!currentUser) {
      return { success: false, message: 'İstifadəçi tapılmadı' };
    }

    if (!currentUser.isSuperAdmin) {
      return { success: false, message: 'Yalnız superadmin bu funksiyaları edə bilər' };
    }

    return { success: true, user: currentUser };
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return { success: false, message: 'Yanlış token' };
    }
    return { success: false, message: 'Server xətası' };
  }
};

// Müəllimi tam adına və department/specialty görə tap
const findTeacherByNameAndContext = async (fullName, specialtyName, departmentName) => {
  try {
    // Tam adı hissələrə ayır (ad soyad ata_adı formatında)
    const nameParts = fullName.trim().split(/\s+/);
    
    if (nameParts.length < 3) {
      throw new Error(`Müəllimin tam adı (ad soyad ata_adı) formatında olmalıdır. Aldınız: "${fullName}"`);
    }

    const name = nameParts[0];
    const surname = nameParts[1];
    const fathername = nameParts.slice(2).join(' '); // Ata adında boşluq ola bilər

    // Əvvəlcə specialty və department ID-lərini tap
    const specialty = specialtyName ? await Speciality.findOne({ specialityName: specialtyName }) : null;
    const department = departmentName ? await Department.findOne({ departmentName: departmentName }) : null;

    // Adı, soyadı və ata adı ilə müəllimləri tap
    const teacherQuery = {
      name: { $regex: new RegExp(`^${name}$`, 'i') },
      surname: { $regex: new RegExp(`^${surname}$`, 'i') },
      fathername: { $regex: new RegExp(`^${fathername}$`, 'i') }
    };

    let teachers = await Teacher.find(teacherQuery).populate('speciality');

    if (teachers.length === 0) {
      throw new Error(`Müəllim "${fullName}" tapılmadı`);
    }

    // Əgər yalnız bir müəllim varsa, onu qaytar
    if (teachers.length === 1) {
      return teachers[0];
    }

    // Çoxlu müəllim varsa, specialty və ya department görə fərqləndir
    if (specialty) {
      const teacherWithSpecialty = teachers.find(teacher => 
        teacher.speciality && teacher.speciality._id.toString() === specialty._id.toString()
      );
      if (teacherWithSpecialty) {
        return teacherWithSpecialty;
      }
    }

    // Əgər specialty ilə tapılmadısa və department verilmişsə
    if (department && teachers.length > 1) {
      // Bu halda müəllimin hansı department-də işlədiyini müəyyənləşdirmək üçün
      // əlavə məntiq lazım ola bilər. Həmçilən Teacher modelində department əlavə etmək lazım ola bilər
      console.warn('Çoxlu müəllim tapıldı, lakin fərqləndirilə bilmədi');
    }

    // Əgər hələ də fərqləndirilə bilməzsə, ilk tapılanı qaytar və xəbərdarlıq ver
    console.warn(`"${fullName}" adında ${teachers.length} müəllim tapıldı. İlki seçildi.`);
    return teachers[0];

  } catch (error) {
    throw error;
  }
};

// Adlara görə ID-ləri tap (yenilənmiş versiya)
const findIdsByNames = async (teacherFullName, specialtyName, departmentName, roomName) => {
  try {
    const teacher = await findTeacherByNameAndContext(teacherFullName, specialtyName, departmentName);
    const specialty = await Speciality.findOne({ specialityName: specialtyName });
    const department = await Department.findOne({ departmentName: departmentName });
    const room = await Room.findOne({ roomName: roomName });

    if (!teacher) throw new Error(`Müəllim "${teacherFullName}" tapılmadı`);
    if (!specialty) throw new Error(`İxtisas "${specialtyName}" tapılmadı`);
    if (!department) throw new Error(`Kafedra "${departmentName}" tapılmadı`);
    if (!room) throw new Error(`Otaq "${roomName}" tapılmadı`);

    return {
      teacherId: teacher._id,
      specialtyId: specialty._id,
      departmentId: department._id,
      roomId: room._id
    };
  } catch (error) {
    throw error;
  }
};

// Bütün cədvəlləri əldə et (admin və ya superadmin)
export const getAllSchedules = async (req, res) => {
  try {
    const { token } = req.params;

    // Admin və ya superadmin yoxlaması
    const authCheck = await checkAdminAuth(token);
    if (!authCheck.success) {
      return res.status(authCheck.message === 'Yalnız admin və ya superadmin bu funksiyaları edə bilər' ? 403 : 401).json({
        success: false,
        message: authCheck.message
      });
    }

    const schedules = await Schedule.find({})
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName')
      .sort({ weekStartDate: 1, dayIndex: 1, timeSlot: 1 });

    res.status(200).json({
      success: true,
      message: 'Bütün cədvəllər uğurla əldə edildi',
      schedules,
      count: schedules.length
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server xətası',
      error: error.message
    });
  }
};

// Tək cədvəl əldə et (admin və ya superadmin)
export const getSingleSchedule = async (req, res) => {
  try {
    const { token, id } = req.params;

    // Admin və ya superadmin yoxlaması
    const authCheck = await checkAdminAuth(token);
    if (!authCheck.success) {
      return res.status(authCheck.message === 'Yalnız admin və ya superadmin bu funksiyaları edə bilər' ? 403 : 401).json({
        success: false,
        message: authCheck.message
      });
    }

    const schedule = await Schedule.findById(id)
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName');

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: 'Cədvəl tapılmadı'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Cədvəl uğurla əldə edildi',
      schedule
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server xətası',
      error: error.message
    });
  }
};

// Müəyyən həftənin bütün cədvəllərini əldə et
export const getScheduleByWeek = async (req, res) => {
  try {
    const { token } = req.params;
    const { weekStartDate } = req.query;

    // Admin və ya superadmin yoxlaması
    const authCheck = await checkAdminAuth(token);
    if (!authCheck.success) {
      return res.status(authCheck.message === 'Yalnız admin və ya superadmin bu funksiyaları edə bilər' ? 403 : 401).json({
        success: false,
        message: authCheck.message
      });
    }

    // Parametrləri yoxla
    if (!weekStartDate) {
      return res.status(400).json({
        success: false,
        message: 'weekStartDate tələb olunur'
      });
    }

    const schedules = await Schedule.find({
      weekStartDate: new Date(weekStartDate)
    })
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName')
      .sort({ dayIndex: 1, timeSlot: 1 });

    // Həftə üzrə qruplaşdırılmış məlumat
    const weekSchedule = {
      Monday: [],    // dayIndex: 0
      Tuesday: [],   // dayIndex: 1
      Wednesday: [], // dayIndex: 2
      Thursday: [],  // dayIndex: 3
      Friday: [],    // dayIndex: 4
      Saturday: [],  // dayIndex: 5
      Sunday: []     // dayIndex: 6
    };

    const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    // Cədvəlləri günlərə görə qruplaşdır
    schedules.forEach(schedule => {
      const dayName = dayNames[schedule.dayIndex];
      if (dayName) {
        weekSchedule[dayName].push(schedule);
      }
    });

    res.status(200).json({
      success: true,
      message: 'Həftəlik cədvəl uğurla əldə edildi',
      weekStartDate: weekStartDate,
      schedules: weekSchedule,
      totalCount: schedules.length,
      dayWiseCounts: {
        Monday: weekSchedule.Monday.length,
        Tuesday: weekSchedule.Tuesday.length,
        Wednesday: weekSchedule.Wednesday.length,
        Thursday: weekSchedule.Thursday.length,
        Friday: weekSchedule.Friday.length,
        Saturday: weekSchedule.Saturday.length,
        Sunday: weekSchedule.Sunday.length
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server xətası',
      error: error.message
    });
  }
};

// Müəyyən gün və saata görə cədvəli əldə et (köhnə funksiya saxlanıldı)
export const getScheduleByDayAndTime = async (req, res) => {
  try {
    const { token } = req.params;
    const { dayIndex, timeSlot, weekStartDate } = req.query;

    // Admin və ya superadmin yoxlaması
    const authCheck = await checkAdminAuth(token);
    if (!authCheck.success) {
      return res.status(authCheck.message === 'Yalnız admin və ya superadmin bu funksiyaları edə bilər' ? 403 : 401).json({
        success: false,
        message: authCheck.message
      });
    }

    // Parametrləri yoxla
    if (dayIndex === undefined || !timeSlot || !weekStartDate) {
      return res.status(400).json({
        success: false,
        message: 'DayIndex, timeSlot və weekStartDate tələb olunur'
      });
    }

    const schedules = await Schedule.find({
      dayIndex: parseInt(dayIndex),
      timeSlot,
      weekStartDate: new Date(weekStartDate)
    })
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName');

    res.status(200).json({
      success: true,
      message: 'Cədvəl uğurla əldə edildi',
      schedules,
      count: schedules.length
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server xətası',
      error: error.message
    });
  }
};

// Yeni cədvəl yarat (yalnız superadmin)
export const createSchedule = async (req, res) => {
  try {
    const { token } = req.params;
    const { weekStartDate, slots, isNonWorkingDay = false } = req.body;

    // Superadmin yoxlaması
    const authCheck = await checkSuperAdminAuth(token);
    if (!authCheck.success) {
      return res.status(authCheck.message === 'Yalnız superadmin bu funksiyaları edə bilər' ? 403 : 401).json({
        success: false,
        message: authCheck.message
      });
    }

    // Məcburi sahələri yoxla
    if (!weekStartDate || !slots || !Array.isArray(slots)) {
      return res.status(400).json({
        success: false,
        message: 'WeekStartDate və slots (array) tələb olunur'
      });
    }

    const createdSchedules = [];
    const errors = [];

    for (let i = 0; i < slots.length; i++) {
      try {
        const slot = slots[i];
        const { dayIndex, timeSlot, teacher, specialty, department, room } = slot;

        // Slot məlumatlarını yoxla
        if (dayIndex === undefined || !timeSlot || !teacher || !specialty || !department || !room) {
          errors.push(`Slot ${i + 1}: Bütün sahələr tələb olunur`);
          continue;
        }

        // Müəllim məlumatlarını yoxla
        if (!teacher || typeof teacher !== 'string' || teacher.trim().length === 0) {
          errors.push(`Slot ${i + 1}: Müəllimin tam adı tələb olunur (məs: "Əli Məmmədov Həsən")`);
          continue;
        }

        // Adlara görə ID-ləri tap
        const ids = await findIdsByNames(teacher, specialty, department, room);

        // Eyni gün, saat və otaqda başqa dərs varmı yoxla
        const existingSchedule = await Schedule.findOne({
          dayIndex,
          timeSlot,
          room: ids.roomId,
          weekStartDate: new Date(weekStartDate)
        });

        if (existingSchedule) {
          errors.push(`Slot ${i + 1}: Bu gün, saat və otaqda artıq dərs var`);
          continue;
        }

        // Eyni müəllim eyni vaxtda başqa yerdə dərs keçirirmi yoxla
        const teacherConflict = await Schedule.findOne({
          dayIndex,
          timeSlot,
          teacher: ids.teacherId,
          weekStartDate: new Date(weekStartDate)
        });

        if (teacherConflict) {
          errors.push(`Slot ${i + 1}: Müəllim bu vaxtda başqa yerdə dərs keçirir`);
          continue;
        }

        // Yeni cədvəl yarat
        const newSchedule = new Schedule({
          teacher: ids.teacherId,
          specialty: ids.specialtyId,
          department: ids.departmentId,
          room: ids.roomId,
          dayIndex,
          timeSlot,
          weekStartDate: new Date(weekStartDate),
          isScheduled: true,
          isNonWorkingDay
        });

        await newSchedule.save();
        
        // Populate edilmiş versiyasını əldə et
        const populatedSchedule = await Schedule.findById(newSchedule._id)
          .populate('teacher', 'name surname fathername')
          .populate('specialty', 'specialityName')
          .populate('department', 'departmentName')
          .populate('room', 'roomName');

        createdSchedules.push(populatedSchedule);

      } catch (error) {
        errors.push(`Slot ${i + 1}: ${error.message}`);
      }
    }

    if (errors.length > 0 && createdSchedules.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Heç bir cədvəl yaradıla bilmədi',
        errors
      });
    }

    res.status(201).json({
      success: true,
      message: `${createdSchedules.length} cədvəl uğurla yaradıldı`,
      schedules: createdSchedules,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server xətası',
      error: error.message
    });
  }
};

// Cədvəli yenilə (yalnız superadmin)
// Mövcud updateSchedule funksiyasını düzəlt
export const updateSchedule = async (req, res) => {
  try {
    const { token } = req.params;
    
    // İki fərqli struktur dəstəkləyək
    let requestData;
    
    // Əgər slots array varsa - yeni format
    if (req.body.slots && Array.isArray(req.body.slots)) {
      if (req.body.slots.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'slots array boş ola bilməz'
        });
      }
      
      // İlk slot-u götürək (bir dənə slot olduğunu fərz edirik)
      const slot = req.body.slots[0];
      requestData = {
        weekStartDate: req.body.weekStartDate,
        dayIndex: slot.dayIndex,
        timeSlot: slot.timeSlot,
        teacher: slot.teacher,
        specialty: slot.specialty,
        department: slot.department,
        room: slot.room,
        isNonWorkingDay: req.body.isNonWorkingDay
      };
    } else {
      // Köhnə format - birbaşa body-dən al
      requestData = req.body;
    }

    const { 
      weekStartDate, 
      dayIndex, 
      timeSlot, 
      teacher, 
      specialty, 
      department, 
      room, 
      isNonWorkingDay 
    } = requestData;

    // Superadmin yoxlaması
    const authCheck = await checkSuperAdminAuth(token);
    if (!authCheck.success) {
      return res.status(403).json({ success: false, message: authCheck.message });
    }

    // Əsas parametrləri yoxla
    if (!weekStartDate || dayIndex === undefined || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'weekStartDate, dayIndex və timeSlot mütləqdir'
      });
    }

    // Mövcud cədvəli tap
    const existingSchedule = await Schedule.findOne({
      weekStartDate: new Date(weekStartDate),
      dayIndex: parseInt(dayIndex),
      timeSlot
    });

    if (!existingSchedule) {
      return res.status(404).json({ 
        success: false, 
        message: 'Bu gün və saatda cədvəl tapılmadı' 
      });
    }

    const updateData = {};

    // Teacher yeniləməsi
    if (teacher !== undefined) {
      if (!teacher || typeof teacher !== 'string' || teacher.trim().length === 0) {
        return res.status(400).json({ 
          success: false, 
          message: 'Müəllimin tam adı tələb olunur (məs: "Əli Məmmədov Həsən")' 
        });
      }

      const teacherDoc = await findTeacherByNameAndContext(
        teacher.trim(), 
        specialty, 
        department
      );
      
      // Müəllim konflikti yoxla
      const teacherConflict = await Schedule.findOne({
        dayIndex: parseInt(dayIndex),
        timeSlot,
        teacher: teacherDoc._id,
        weekStartDate: new Date(weekStartDate),
        _id: { $ne: existingSchedule._id }
      });

      if (teacherConflict) {
        return res.status(400).json({ 
          success: false, 
          message: 'Bu müəllim həmin vaxtda başqa yerdə dərs keçirir' 
        });
      }
      
      updateData.teacher = teacherDoc._id;
    }

    // Specialty yeniləməsi
    if (specialty !== undefined) {
      const specialtyDoc = await Speciality.findOne({ specialityName: specialty });
      if (!specialtyDoc) {
        return res.status(400).json({ 
          success: false, 
          message: `İxtisas "${specialty}" tapılmadı` 
        });
      }
      updateData.specialty = specialtyDoc._id;
    }

    // Department yeniləməsi
    if (department !== undefined) {
      const departmentDoc = await Department.findOne({ departmentName: department });
      if (!departmentDoc) {
        return res.status(400).json({ 
          success: false, 
          message: `Kafedra "${department}" tapılmadı` 
        });
      }
      updateData.department = departmentDoc._id;
    }

    // Room yeniləməsi
    if (room !== undefined) {
      const roomDoc = await Room.findOne({ roomName: room });
      if (!roomDoc) {
        return res.status(400).json({ 
          success: false, 
          message: `Otaq "${room}" tapılmadı` 
        });
      }
      
      // Otaq konflikti yoxla
      const roomConflict = await Schedule.findOne({
        dayIndex: parseInt(dayIndex),
        timeSlot,
        room: roomDoc._id,
        weekStartDate: new Date(weekStartDate),
        _id: { $ne: existingSchedule._id }
      });

      if (roomConflict) {
        return res.status(400).json({ 
          success: false, 
          message: 'Bu otaqda həmin vaxtda artıq dərs var' 
        });
      }
      
      updateData.room = roomDoc._id;
    }

    // isNonWorkingDay yeniləməsi
    if (isNonWorkingDay !== undefined) {
      updateData.isNonWorkingDay = isNonWorkingDay;
    }

    // Əgər heç bir sahə verilməyibsə
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Yeniləmək üçün ən azı bir sahə göndərin (teacher, specialty, department, room və ya isNonWorkingDay)'
      });
    }

    // Cədvəli yenilə
    const updatedSchedule = await Schedule.findByIdAndUpdate(
      existingSchedule._id, 
      updateData, 
      { new: true }
    )
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName');

    res.status(200).json({
      success: true,
      message: 'Cədvəl uğurla yeniləndi',
      schedule: updatedSchedule,
      updatedFields: Object.keys(updateData)
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Server xətası', 
      error: error.message 
    });
  }
};

// DELETE üçün deleteSchedule funksiyasını da düzəlt
export const deleteSchedule = async (req, res) => {
  try {
    const { token } = req.params;
    
    // İki fərqli struktur dəstəkləyək
    let requestData;
    
    // Əgər slots array varsa - yeni format
    if (req.body.slots && Array.isArray(req.body.slots)) {
      if (req.body.slots.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'slots array boş ola bilməz'
        });
      }
      
      const slot = req.body.slots[0];
      requestData = {
        weekStartDate: req.body.weekStartDate,
        dayIndex: slot.dayIndex,
        timeSlot: slot.timeSlot
      };
    } else {
      // Köhnə format
      requestData = req.body;
    }

    const { weekStartDate, dayIndex, timeSlot } = requestData;

    // Superadmin yoxlaması
    const authCheck = await checkSuperAdminAuth(token);
    if (!authCheck.success) {
      return res.status(403).json({ success: false, message: authCheck.message });
    }

    // Parametrləri yoxla
    if (!weekStartDate || dayIndex === undefined || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'weekStartDate, dayIndex və timeSlot mütləqdir'
      });
    }

    // Silinəcək cədvəli tap
    const scheduleToDelete = await Schedule.findOne({
      weekStartDate: new Date(weekStartDate),
      dayIndex: parseInt(dayIndex),
      timeSlot
    })
      .populate('teacher', 'name surname fathername')
      .populate('specialty', 'specialityName')
      .populate('department', 'departmentName')
      .populate('room', 'roomName');

    if (!scheduleToDelete) {
      return res.status(404).json({ 
        success: false, 
        message: 'Bu gün və saatda silinəcək cədvəl tapılmadı' 
      });
    }

    // Cədvəli sil
    await Schedule.deleteOne({ _id: scheduleToDelete._id });

    const dayNames = {
      0: 'Bazar ertəsi',
      1: 'Çərşənbə axşamı',
      2: 'Çərşənbə',
      3: 'Cümə axşamı',
      4: 'Cümə',
      5: 'Şənbə',
      6: 'Bazar'
    };

    res.status(200).json({
      success: true,
      message: `${dayNames[dayIndex]} günü, ${timeSlot} saatındakı dərs uğurla silindi`,
      deletedSchedule: {
        weekStartDate: scheduleToDelete.weekStartDate,
        dayIndex: scheduleToDelete.dayIndex,
        timeSlot: scheduleToDelete.timeSlot,
        teacher: `${scheduleToDelete.teacher.name} ${scheduleToDelete.teacher.surname} ${scheduleToDelete.teacher.fathername}`,
        specialty: scheduleToDelete.specialty.specialityName,
        department: scheduleToDelete.department.departmentName,
        room: scheduleToDelete.room.roomName
      }
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Server xətası', 
      error: error.message 
    });
  }
};

// Yalnız isNonWorkingDay update etmək üçün ayrı funksiya
export const updateWorkingDayStatus = async (req, res) => {
  try {
    const { token } = req.params;
    const { weekStartDate, dayIndex, isNonWorkingDay } = req.body;

    // Superadmin yoxlaması
    const authCheck = await checkSuperAdminAuth(token);
    if (!authCheck.success) {
      return res.status(403).json({ success: false, message: authCheck.message });
    }

    // Parametrləri yoxla
    if (!weekStartDate || dayIndex === undefined || isNonWorkingDay === undefined) {
      return res.status(400).json({
        success: false,
        message: 'weekStartDate, dayIndex və isNonWorkingDay mütləqdir'
      });
    }

    // Həmin gündəki bütün schedule-ları tap və yenilə
    const updateResult = await Schedule.updateMany(
      {
        weekStartDate: new Date(weekStartDate),
        dayIndex: parseInt(dayIndex)
      },
      { 
        $set: { isNonWorkingDay: isNonWorkingDay }
      }
    );

    if (updateResult.matchedCount === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Bu gün üçün heç bir cədvəl tapılmadı' 
      });
    }

    const dayNames = {
      0: 'Bazar ertəsi',
      1: 'Çərşənbə axşamı', 
      2: 'Çərşənbə',
      3: 'Cümə axşamı',
      4: 'Cümə',
      5: 'Şənbə',
      6: 'Bazar'
    };

    res.status(200).json({
      success: true,
      message: `${dayNames[dayIndex]} günü üçün iş günü statusu yeniləndi`,
      updatedCount: updateResult.modifiedCount,
      isNonWorkingDay: isNonWorkingDay
    });

  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: 'Server xətası', 
      error: error.message 
    });
  }
};