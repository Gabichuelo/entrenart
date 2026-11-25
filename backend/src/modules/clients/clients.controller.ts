import { type ClientType } from '@prisma/client';
import { type NextFunction, type Request, type Response } from 'express';
import {
  type AssignMembershipInput,
  type CheckInInput,
  type CreateClientDocumentInput,
  type CreateClientInput,
  type CreateMembershipPlanInput,
  type UpdateClientDocumentInput,
  type UpdateClientInput,
  type UpdateMembershipInput,
} from './clients.schema';
import {
  assignClientMembership,
  createClient,
  createClientDocument,
  createMembershipPlan,
  generateClientPdf,
  getClientById,
  getMyClientProfile,
  listClients,
  listMembershipPlans,
  performAccessCheckIn,
  softDeleteClient,
  updateClient,
  updateClientDocument,
  updateClientMembership,
} from './clients.service';

export async function listClientsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const clients = await listClients({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      clientType: req.query.clientType as ClientType | undefined,
      isActive:
        typeof req.query.isActive === 'boolean' ? (req.query.isActive as boolean) : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
    });
    res.status(200).json({ clients });
  } catch (err) {
    next(err);
  }
}

export async function getMyClientHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const client = await getMyClientProfile(req.user!.userId);
    res.status(200).json({ client });
  } catch (err) {
    next(err);
  }
}

export async function getClientHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const client = await getClientById(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.status(200).json({ client });
  } catch (err) {
    next(err);
  }
}

export async function getClientPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const pdf = await generateClientPdf(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${pdf.filename}"`);
    res.status(200).send(pdf.buffer);
  } catch (err) {
    next(err);
  }
}

export async function createClientHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const client = await createClient(req.body as CreateClientInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ client });
  } catch (err) {
    next(err);
  }
}

export async function updateClientHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const client = await updateClient(req.params.id!, req.body as UpdateClientInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ client });
  } catch (err) {
    next(err);
  }
}

export async function deleteClientHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const client = await softDeleteClient(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ client, message: 'Cliente dado de baja correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function listPlansHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const plans = await listMembershipPlans();
    res.status(200).json({ plans });
  } catch (err) {
    next(err);
  }
}

export async function createPlanHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const plan = await createMembershipPlan(req.body as CreateMembershipPlanInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
}

export async function checkInHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await performAccessCheckIn(req.body as CheckInInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function createDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const document = await createClientDocument(
      req.params.id!,
      req.body as CreateClientDocumentInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(201).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function updateDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const document = await updateClientDocument(
      req.params.id!,
      req.params.docId!,
      req.body as UpdateClientDocumentInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function assignMembershipHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const membership = await assignClientMembership(
      req.params.id!,
      req.body as AssignMembershipInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(201).json({ membership });
  } catch (err) {
    next(err);
  }
}

export async function updateMembershipHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const membership = await updateClientMembership(
      req.params.id!,
      req.params.membershipId!,
      req.body as UpdateMembershipInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ membership });
  } catch (err) {
    next(err);
  }
}
