# Especificación de Seguridad — El Punto POS

## 1. Invariantes de Datos
- Todos los datos viven bajo `/users/{userId}/...` y pertenecen exclusivamente al usuario autenticado (`request.auth.uid == userId`) con correo verificado (`request.auth.token.email_verified == true`).
- Ningún usuario puede leer, listar, crear, modificar ni eliminar documentos de otro `userId`.
- `ownerId` y `createdAt` son inmutables tras su creación; `createdAt` y `updatedAt` deben coincidir con `request.time`.
- Toda operación `list` exige validación estricta sobre `resource.data.ownerId == request.auth.uid` además de `isOwner(userId)`.
- Las órdenes se crean únicamente con `status == 'pagada'`; su única actualización permitida es la transición terminal `pagada -> cancelada` (sin volver a `pagada`).
- Ningún documento acepta campos sombra (`hasAll` + `hasOnly` en `create`, `affectedKeys().hasOnly(...)` en `update`).
- Todas las cadenas tienen límites `.size()` y todas las listas están acotadas (`<= 60` renglones por orden, `<= 20` categorías, `<= 12` referencias rápidas, `<= 6` propinas rápidas).

## 2. "Dirty Dozen" Payloads (Pruebas Adversariales)
1. **Cross-Tenant Read**: Usuario B intenta leer `/users/userA/orders/ord1` → DENY.
2. **OwnerId Spoofing**: Usuario A crea orden con `ownerId: 'userB'` → DENY.
3. **Unverified Email Write**: Usuario con `email_verified: false` intenta crear platillo → DENY.
4. **Shadow Field Injection**: Crear `menuItem` incluyendo `{ isAdmin: true }` → DENY.
5. **ID Poisoning**: Crear `menuItem` con `itemId` de 200 caracteres o caracteres inválidos (`../bad`) → DENY.
6. **Client Timestamp Forgery**: Crear orden con `createdAt` antiguo en lugar de `request.time` → DENY.
7. **Terminal State Reversal**: Actualizar orden con `status: 'cancelada'` de vuelta a `status: 'pagada'` → DENY.
8. **Order Total Tampering on Update**: Intentar modificar `total` o `subtotal` en una orden existente → DENY.
9. **Empty or Oversized Items List**: Crear orden con `items: []` o `items.size() > 60` → DENY.
10. **String Exhaustion**: Crear orden con `notes` de 5,000 caracteres → DENY.
11. **Negative Price / Invalid Enum**: Crear `menuItem` con `price: -10` o orden con `paymentMethod: 'crypto'` → DENY.
12. **Blanket List Query Without Owner Gate**: Intentar `list` sobre `/users/userB/orders` → DENY.
