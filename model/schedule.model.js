// model/schedule.model.js
import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema({
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Teacher',
    required: true
  },
  specialty: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Speciality',
    required: true
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true
  },
  room: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Room',
    required: true
  },
  dayIndex: {
    type: Number,
    required: true,
    min: 0,
    max: 6 // 0-6 arası həftənin günü
  },
  timeSlot: {
    type: String,
    required: true,
    trim: true // məsələn "09:30"
  },
  weekStartDate: {
    type: Date,
    required: true // həftənin bazar ertəsi tarixi
  },
  isScheduled: {
    type: Boolean,
    default: true // cədvəl təyin olunubsa
  },
  isNonWorkingDay: {
    type: Boolean,
    default: false // qeyri-iş günü olub olmadığını saxlamaq üçün
  }
}, {
  timestamps: true
});

// Eyni gün, saat və otaqda iki dərs olmamaq üçün index
scheduleSchema.index({ 
  dayIndex: 1, 
  timeSlot: 1, 
  room: 1, 
  weekStartDate: 1 
}, { unique: true });

const Schedule = mongoose.model('Schedule', scheduleSchema);

export default Schedule;