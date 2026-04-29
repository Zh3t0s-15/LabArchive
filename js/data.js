// Este arreglo actúa como "semilla" o base de datos simulada inicial.
// Puebla la página la primera vez que se visita y no hay datos en LocalStorage.
const laboratorios = [
  {
    id: 1743724800001,
    nombre: "Configuracion de redes VLAN",
    autor: "Ing. Laura Mendoza",
    categoria: "Redes",
    fecha: "2026-03-12",
    descripcion: "Practica para segmentar una red academica mediante VLAN y verificar conectividad entre equipos.",
    archivo: "guia-vlan.pdf"
  },
  {
    id: 1743724800002,
    nombre: "API basica con JavaScript",
    autor: "Mg. Carlos Rivas",
    categoria: "Programación",
    fecha: "2026-03-18",
    descripcion: "Laboratorio introductorio para estructurar endpoints simulados y comprender el flujo de peticiones.",
    archivo: "api-basica-js.pdf"
  },
  {
    id: 1743724800003,
    nombre: "Despliegue inicial en la nube",
    autor: "Dra. Patricia Salazar",
    categoria: "Cloud Computing",
    fecha: "2026-03-21",
    descripcion: "Guia para reconocer servicios de computo en la nube y preparar un entorno de prueba academico.",
    archivo: "despliegue-cloud.pdf"
  },
  {
    id: 1743724800004,
    nombre: "Analisis de contrasenas seguras",
    autor: "Ing. Mateo Flores",
    categoria: "Ciberseguridad",
    fecha: "2026-03-25",
    descripcion: "Actividad orientada a evaluar criterios basicos de seguridad y buenas practicas de proteccion.",
    archivo: "contrasenas-seguras.pdf"
  },
  {
    id: 1743724800005,
    nombre: "Modelo relacional de biblioteca",
    autor: "Mg. Sofia Paredes",
    categoria: "Base de Datos",
    fecha: "2026-03-27",
    descripcion: "Ejercicio para disenar entidades, relaciones y claves principales de un sistema bibliotecario.",
    archivo: "modelo-biblioteca.pdf"
  },
  {
    id: 1743724800006,
    nombre: "Gestion de procesos en Linux",
    autor: "Ing. Andres Gutierrez",
    categoria: "Sistemas Operativos",
    fecha: "2026-04-01",
    descripcion: "Practica para observar procesos, prioridades y comandos de monitoreo en un entorno Linux.",
    archivo: "procesos-linux.pdf"
  },
  {
    id: 1743724800007,
    nombre: "Maquetacion semantica HTML",
    autor: "Lic. Valeria Torres",
    categoria: "Desarrollo Web",
    fecha: "2026-04-03",
    descripcion: "Laboratorio para construir una estructura web clara usando etiquetas semanticas y jerarquia visual.",
    archivo: "maquetacion-html.pdf"
  },
  {
    id: 1743724800008,
    nombre: "Medicion de senales con osciloscopio",
    autor: "Ing. Diego Herrera",
    categoria: "Electrónica",
    fecha: "2026-04-05",
    descripcion: "Actividad para interpretar senales electricas basicas y registrar resultados de medicion.",
    archivo: "senales-osciloscopio.pdf"
  },
  {
    id: 1743724800009,
    nombre: "Consultas SQL de reportes academicos",
    autor: "Mg. Emilia Vargas",
    categoria: "Base de Datos",
    fecha: "2026-04-08",
    descripcion: "Practica para elaborar consultas de seleccion, agrupacion y ordenamiento sobre datos academicos.",
    archivo: "consultas-sql.pdf"
  },
  {
    id: 1743724800010,
    nombre: "Enrutamiento estatico entre sedes",
    autor: "Ing. Raul Caceres",
    categoria: "Redes",
    fecha: "2026-04-10",
    descripcion: "Guia para configurar rutas estaticas y validar comunicacion entre redes de una institucion.",
    archivo: "enrutamiento-estatico.pdf"
  }
];
