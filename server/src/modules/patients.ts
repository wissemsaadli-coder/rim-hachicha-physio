import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

/** Loads an existing patient account or fails with PATIENT_NOT_FOUND. */
export async function requirePatient(id: string) {
  const patient = await User.findById(id);
  if (!patient || patient.role !== 'client') throw AppError.notFound('PATIENT_NOT_FOUND');
  return patient;
}
