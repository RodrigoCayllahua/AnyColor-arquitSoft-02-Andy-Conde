// =============================================================
// Módulo Clientas: vista CRM (historial resumido de cada clienta)
// =============================================================
import { Module } from '@nestjs/common';
import { ClientasController } from './clientas.controller';

@Module({ controllers: [ClientasController] })
export class ClientasModule {}
