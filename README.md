# Floor-Plan AI application

The application allows users to convert 2D floor plans (PNG, JPG, or PDF) into downloadable, photorealistic 3D renders using AI.

[Floor Plan AI](https://fplan-ai.vercel.app/)

## Tech-stack

React • Vite • Tailwind CSS • Puter • TypeScript • ESLint • Prettier • Husky • React Router

 - Built with React and React Router, bundled with Vite, and styled with Tailwind CSS.
 - Authentication, hosting, and worker APIs with Puter. 
 - Also using TypeScript, ESLint, Prettier, and Husky

## Getting Started

### Installation

Install the dependencies:

```bash
npm install
```

### Environment

Create an `.env` file and add your worker url. 

```
VITE_PUTER_WORKER_URL=<your-puter-worker-url>
```

### Development

```bash
npm run dev
```

Your application will be available at `http://localhost:5173`.

### Build

```bash
npm run build
npm start
```

