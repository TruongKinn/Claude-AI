export * from './documents.service';
import { DocumentsApi } from './documents.service';
export * from './shipments.service';
import { ShipmentsApi } from './shipments.service';
export * from './warehouses.service';
import { WarehousesApi } from './warehouses.service';
export const APIS = [DocumentsApi, ShipmentsApi, WarehousesApi];
