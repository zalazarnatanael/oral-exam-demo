import type { Criterion, Language } from "./types";

export type Sample = {
  id: "cv" | "essay";
  title: Record<Language, string>;
  document: Record<Language, string>;
  questions: Record<Language, string[]>;
  criteria: Record<Language, Criterion[]>;
};

/** The resume has no phone, email, address or client names: the text is sent to OpenAI. */
const CV_EN = `Natanael — Senior Full Stack Engineer, 12 years of experience.

E-learning platform (Zato Devs). Led the engineering team and designed the AWS infrastructure. Built a video pipeline for files from 100 MB to 20 GB: presigned multipart uploads to S3, HLS transcoding with MediaConvert and delivery through CloudFront signed URLs, so no media touches the app server. Integrated payments with signed webhooks and idempotent reconciliation jobs.

MiAgendita (Zato Devs). Multi-tenant, white-label booking SaaS for salons. Chose the architecture, talked with the clients, turned their needs into tasks for the team and reviewed the work. Integrated payments, email and WhatsApp notifications.

Legacy modernization for a US fintech. Migrated a web platform from the early 2000s to React with an AI-assisted workflow, keeping the same content, forms, validations and reports.

Skills: Next.js, React, TypeScript, Node.js, PostgreSQL, AWS, GraphQL.`;

const CV_ES = `Natanael — Senior Full Stack Engineer, 12 años de experiencia.

Plataforma de e-learning (Zato Devs). Lideró el equipo de ingeniería y diseñó la infraestructura en AWS. Armó un pipeline de video para archivos de 100 MB a 20 GB: subidas multipart prefirmadas a S3, conversión a HLS con MediaConvert y entrega con URLs firmadas de CloudFront, así ningún video pasa por el servidor. Integró pagos con webhooks firmados y procesos de conciliación idempotentes.

MiAgendita (Zato Devs). SaaS de turnos multi-tenant y white-label para salones. Eligió la arquitectura, habló con los clientes, convirtió lo que necesitaban en tareas para el equipo y revisó el trabajo. Integró pagos y notificaciones por email y WhatsApp.

Modernización de un sistema legacy para una fintech de EE.UU. Migró a React una plataforma web de principios de los 2000 con ayuda de IA, manteniendo el mismo contenido, formularios, validaciones y reportes.

Skills: Next.js, React, TypeScript, Node.js, PostgreSQL, AWS, GraphQL.`;

const ESSAY_EN = `Should cities make public transport free?

Many cities want fewer cars, and free public transport looks like an easy answer. In this essay I argue that free tickets alone are not enough: frequency matters more than price.

First, most drivers do not choose the car because the bus is expensive. They choose it because the bus is slow or does not come. If a bus passes every thirty minutes, a free ticket does not solve the wait.

Second, free transport has a cost. The money from tickets has to come from taxes, and it could pay for more buses instead. However, free tickets do help people with low incomes, for whom the price is a real barrier.

For this reason I propose a mixed model: free transport for people with low incomes and students, and investment in frequency for everyone else. A city should measure success by how many car trips disappear, not by how many tickets it gives away.`;

const ESSAY_ES = `¿Las ciudades deberían tener transporte público gratuito?

Muchas ciudades quieren menos autos, y el transporte gratuito parece una respuesta fácil. En este ensayo sostengo que el boleto gratis no alcanza: la frecuencia importa más que el precio.

Primero, la mayoría de los conductores no elige el auto porque el colectivo sea caro. Lo elige porque el colectivo es lento o no pasa. Si pasa cada treinta minutos, un boleto gratis no resuelve la espera.

Segundo, la gratuidad tiene un costo. El dinero de los boletos tiene que salir de los impuestos, y podría pagar más colectivos. Sin embargo, el boleto gratis sí ayuda a las personas de bajos ingresos, para quienes el precio es una barrera real.

Por eso propongo un modelo mixto: transporte gratuito para personas de bajos ingresos y estudiantes, e inversión en frecuencia para el resto. Una ciudad debería medir el éxito por los viajes en auto que desaparecen, no por los boletos que regala.`;

export const SAMPLES: Sample[] = [
  {
    id: "essay",
    title: { en: "Student essay", es: "Ensayo de un alumno" },
    document: { en: ESSAY_EN, es: ESSAY_ES },
    questions: {
      en: [
        "In your own words, why do you think free tickets are not enough to take cars off the street?",
        "How does the cost of free tickets connect with your idea of investing in frequency?",
        "How would you convince a driver who already has a bus every five minutes and still takes the car?",
      ],
      es: [
        "Con tus palabras, ¿por qué el boleto gratis no alcanza para sacar autos de la calle?",
        "¿Cómo se relaciona el costo de la gratuidad con tu idea de invertir en frecuencia?",
        "¿Cómo convencerías a un conductor que ya tiene un colectivo cada cinco minutos y sigue usando el auto?",
      ],
    },
    criteria: {
      en: [
        { id: "understanding", name: "Understanding", description: "Explains the argument in their own words, beyond the text." },
        { id: "reasoning", name: "Reasoning", description: "Defends the position and answers objections." },
        { id: "evidence", name: "Examples", description: "Supports ideas with concrete examples or data." },
      ],
      es: [
        { id: "understanding", name: "Comprensión", description: "Explica el argumento con sus palabras, más allá del texto." },
        { id: "reasoning", name: "Razonamiento", description: "Defiende la postura y responde objeciones." },
        { id: "evidence", name: "Ejemplos", description: "Apoya las ideas con ejemplos concretos o datos." },
      ],
    },
  },
  {
    id: "cv",
    title: { en: "My resume", es: "Mi CV" },
    document: { en: CV_EN, es: CV_ES },
    questions: {
      en: [
        "How does a video get from the teacher's computer to the student in your e-learning platform?",
        "Why do your payment webhooks need to be signed, and your reconciliation jobs idempotent?",
        "What would you do differently if you had to migrate that legacy fintech platform to React again?",
      ],
      es: [
        "¿Cómo llega un video desde la computadora del docente hasta el alumno en tu plataforma de e-learning?",
        "¿Por qué los webhooks de pago tienen que estar firmados y la conciliación ser idempotente?",
        "¿Qué harías distinto si tuvieras que migrar otra vez a React esa plataforma legacy de la fintech?",
      ],
    },
    criteria: {
      en: [
        { id: "clarity", name: "Clarity", description: "Explains the work so that a non-specialist can follow it." },
        { id: "depth", name: "Technical depth", description: "Explains why each decision was made and its trade-offs." },
        { id: "ownership", name: "Ownership", description: "Separates what they did from what the team did, with concrete examples." },
      ],
      es: [
        { id: "clarity", name: "Claridad", description: "Explica el trabajo para que lo siga alguien que no es especialista." },
        { id: "depth", name: "Profundidad técnica", description: "Explica por qué tomó cada decisión y qué resignó." },
        { id: "ownership", name: "Aporte propio", description: "Distingue lo que hizo de lo que hizo el equipo, con ejemplos concretos." },
      ],
    },
  },
];
