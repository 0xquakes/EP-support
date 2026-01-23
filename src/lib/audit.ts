import { prisma } from './db'
import { Prisma } from '@prisma/client'

type AuditAction =
  | 'CREATE_CASE'
  | 'EDIT_TRIAGE'
  | 'EDIT_CONSULT'
  | 'EDIT_HYPOTHESES'
  | 'EDIT_PLAN'
  | 'EDIT_MEASURES'
  | 'ADD_MEASURE_ENTRY'
  | 'GENERATE_EXPORT'
  | 'CLOSE_CASE'
  | 'INTERPRET_DOCUMENT'

interface AuditLogParams {
  caseId: string
  userId?: string
  action: AuditAction
  details?: Record<string, unknown>
}

export async function createAuditLog({ caseId, userId, action, details }: AuditLogParams) {
  return prisma.auditLog.create({
    data: {
      caseId,
      userId,
      action,
      details: (details || {}) as Prisma.InputJsonValue,
    },
  })
}
