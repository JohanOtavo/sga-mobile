# SGA Mobile

Cliente universal con Expo SDK 58, React Native y React Native Web. Este repositorio Git es
independiente de los servicios de backend y permite construir los paquetes web, Android e iOS.

## Desarrollo

```powershell
npm ci
npx expo start
```

Para navegador: `npm run web`. Para producir el sitio web estático dentro de Docker: `npm run
build:web`. La URL del API móvil se ajusta con `EXPO_PUBLIC_API_BASE_URL`; en el emulador Android
el valor local por defecto usa `10.0.2.2`.

El diseño web conserva la composición aprobada para laptop de 1440 × 1024 y se reorganiza en una
columna para pantallas móviles. La navegación se gestiona con Expo Router.
