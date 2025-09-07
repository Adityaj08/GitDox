import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface RepositoryAnalysis {
  framework: string;
  features: string[];
  installation: string;
  usage: string;
  projectType: 'web' | 'mobile' | 'desktop' | 'cli' | 'library' | 'api';
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  pythonRequirements: string[];
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}

export const analyzeRepositoryContent = async (
  repoInfo: any,
  contents: any[],
  packageJson: PackageJson | null
): Promise<RepositoryAnalysis> => {
  let framework = "Unknown";
  let features = [];
  let installation = "";
  let usage = "";
  let projectType: 'web' | 'mobile' | 'desktop' | 'cli' | 'library' | 'api' = 'web';
  let dependencies: Record<string, string> = {};
  let devDependencies: Record<string, string> = {};
  let pythonRequirements: string[] = [];

  // Check for requirements.txt for Python projects
  const requirementsTxt = contents.find(file => file.name === 'requirements.txt');
  if (requirementsTxt) {
    try {
      const response = await fetch(requirementsTxt.download_url);
      const text = await response.text();
      pythonRequirements = text.split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));
    } catch (error) {
      console.error('Error fetching requirements.txt:', error);
    }
  }

  // Analyze package.json for JS/TS projects
  if (packageJson?.dependencies) {
    dependencies = packageJson.dependencies;
    devDependencies = packageJson.devDependencies || {};

    // Framework detection
    if (dependencies['react']) {
      if (dependencies['react-native']) {
        framework = "React Native";
        projectType = 'mobile';
      } else if (dependencies['next']) {
        framework = "Next.js";
        projectType = 'web';
      } else {
        framework = "React";
        projectType = 'web';
      }
    } else if (dependencies['vue']) {
      if (dependencies['nuxt']) {
        framework = "Nuxt.js";
      } else {
        framework = "Vue.js";
      }
      projectType = 'web';
    } else if (dependencies['angular'] || dependencies['@angular/core']) {
      framework = "Angular";
      projectType = 'web';
    } else if (dependencies['electron']) {
      framework = "Electron";
      projectType = 'desktop';
    } else if (dependencies['express'] || dependencies['fastify'] || dependencies['koa']) {
      framework = dependencies['express'] ? "Express.js" : dependencies['fastify'] ? "Fastify" : "Koa";
      projectType = 'api';
    } else if (dependencies['commander'] || dependencies['yargs']) {
      framework = "Node.js";
      projectType = 'cli';
  }

    // Generate installation instructions based on detected package manager
    if (contents.find(f => f.name === 'yarn.lock')) {
    installation = `\`\`\`bash
yarn install
\`\`\``;
    } else if (contents.find(f => f.name === 'pnpm-lock.yaml')) {
      installation = `\`\`\`bash
pnpm install
\`\`\``;
    } else {
      installation = `\`\`\`bash
npm install
\`\`\``;
  }

    // Generate usage instructions based on package.json scripts
    if (packageJson.scripts) {
    const startScript = packageJson.scripts.start || packageJson.scripts.dev || packageJson.scripts.serve;
      const buildScript = packageJson.scripts.build;
      
      usage = '```bash\n';
    if (startScript) {
        usage += `# Start the development server\n${startScript.includes('npm') ? startScript : `npm run ${startScript}`}\n\n`;
      }
      if (buildScript) {
        usage += `# Build for production\n${buildScript.includes('npm') ? buildScript : `npm run ${buildScript}`}\n`;
      }
      usage += '```';
    }
  }

  // Analyze Python projects
  if (pythonRequirements.length > 0) {
    // Check for common Python frameworks
    if (pythonRequirements.some(req => req.startsWith('django'))) {
      framework = 'Django';
      projectType = 'web';
    } else if (pythonRequirements.some(req => req.startsWith('flask'))) {
      framework = 'Flask';
      projectType = 'web';
    } else if (pythonRequirements.some(req => req.startsWith('fastapi'))) {
      framework = 'FastAPI';
      projectType = 'api';
    }

    // Generate Python installation instructions
    installation = `\`\`\`bash
# Create and activate virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\\Scripts\\activate

# Install dependencies
pip install -r requirements.txt
\`\`\``;
    }

  // Project type detection based on file patterns
  if (contents.find(f => f.name === 'AndroidManifest.xml' || f.name.endsWith('.xcodeproj'))) {
    projectType = 'mobile';
  } else if (contents.find(f => f.name === 'setup.py' || f.name === 'package.json')) {
    const hasTests = contents.some(f => f.name.includes('test') || f.name.includes('spec'));
    const hasAPI = contents.some(f => f.name.includes('api') || f.name.includes('routes'));
    if (!hasAPI && hasTests) {
      projectType = 'library';
    }
  }

  return { 
    framework, 
    features, 
    installation, 
    usage,
    projectType,
    dependencies,
    devDependencies,
    pythonRequirements
  };
};
