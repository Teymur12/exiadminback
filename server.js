import express from 'express';
import session from 'express-session';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import multer from 'multer';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import registerRoutes from './router/register.router.js';
import SpecialityRouter from './router/speciality.router.js';
import RoomRouter  from './router/room.router.js';
import DepartmentRouter from './router/department.router.js';
import TeacherRouter from './router/teacher.router.js';
import StudentRouter from './router/student.router.js';
import ScheduleRouter from './router/schedule.router.js'
import GroupRouter from './router/group.router.js'
dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
const MongoDB_url = process.env.MONGODB_URL;

const httpServer = createServer(app);
app.use(cookieParser());
app.use(express.static('./'));
app.use(express.json());
app.use(
  cors({
    origin: [
      "http://localhost:3000", // Lokal üçün
      "https://kursadminfront.vercel.app" // Vercel frontend üçün
    ],
    credentials: true,
  })
);

app.use('/api/auth', registerRoutes);
app.use('/api/speciality',SpecialityRouter)
app.use('/api/room',RoomRouter)
app.use('/api/department',DepartmentRouter)
app.use('/api/teacher',TeacherRouter)
app.use('/api/student',StudentRouter)
app.use('/api/schedule',ScheduleRouter)
app.use('/api/group', GroupRouter)
// Database connection - YALNIZ BU SƏTR BURDA QALSIN
httpServer.listen(PORT, () => {
  mongoose.connect(MongoDB_url).then(() => {
    console.log(`Database connected and server listening on ${PORT}`);
  }).catch((error) => {
    console.error('MongoDB connection error:', error);
  });
});