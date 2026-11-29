import { Module } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller';
import { ProductosController } from './productos.controller';

@Module({ controllers: [CatalogoController, ProductosController] })
export class CatalogoModule {}
