import { Module } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller';
import { ProductosController } from './productos.controller';
import { ServiciosAdminController } from './servicios.controller';

@Module({
  controllers: [
    CatalogoController,
    ProductosController,
    ServiciosAdminController,
  ],
})
export class CatalogoModule {}
