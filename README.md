# Floor-Plan AI application

 - Web app for uploading a 2D floor plan and generating a photorealistic top-down 3D render. 

 - Sign in to upload and save your newly 3D rendered transformed image to your dashboard.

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

