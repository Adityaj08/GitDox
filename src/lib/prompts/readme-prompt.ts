interface ReadmePromptParams {
  projectName: string;
  description: string;
  language: string;
  framework: string;
  repoParam?: string;
  repoOwner?: string;
  repoName?: string;
  stars?: number;
  forks?: number;
  license: string;
  enabledPremiumSections?: string[];
  dependencies?: {
    [key: string]: string;
  };
  devDependencies?: {
    [key: string]: string;
  };
  pythonRequirements?: string[];
  projectType?: 'web' | 'mobile' | 'desktop' | 'cli' | 'library' | 'api';
}

// Get default sections that are always included
const getDefaultSections = () => {
  return `
* [**About**](#about)
* [**Overview**](#overview)
* [**Quickstart**](#quickstart)
* [**Installation**](#installation)`;
};

// Get premium sections based on enabled toggles and project type
const getPremiumSections = (enabledSections: string[], projectType: string = 'web') => {
  let sections = '';
  let sectionNumber = 5; // Continue numbering from default sections

  // Map of premium sections with their content
  const premiumSectionsMap: { [key: string]: string } = {
    'Features': '**Features**',
    'Project Structure': '**Project Structure**',
    'Project Index': '**Project Index**',
    'Roadmap': '**Roadmap**',
    'Contribution': '**Contribution**',
    'License': '**License**',
    'Acknowledgements': '**Acknowledgements**'
  };

  // Add enabled premium sections
  enabledSections.forEach(section => {
    if (premiumSectionsMap[section]) {
      const anchor = section.toLowerCase().replace(/\s+/g, '-');
      sections += `* [${premiumSectionsMap[section]}](#${anchor})\n`;
      sectionNumber++;
    }
  });

  // Add project type specific sections if any premium sections are enabled
  if (enabledSections.length > 0) {
    switch(projectType) {
      case 'web':
        sections += `
* [**Browser Support**](#browser-support)
* [**Deployment**](#deployment)
* [**Environment Variables**](#environment-variables)`;
        break;
      case 'mobile':
        sections += `
* [**Platform Support**](#platform-support)
* [**Store Deployment**](#store-deployment)
* [**Deep Linking**](#deep-linking)`;
        break;
      case 'desktop':
        sections += `
* [**System Requirements**](#system-requirements)
* [**Installation**](#installation)
* [**Auto Updates**](#auto-updates)`;
        break;
      case 'cli':
        sections += `
* [**Commands**](#commands)
* [**Configuration**](#configuration)
* [**Shell Completion**](#shell-completion)`;
        break;
      case 'library':
        sections += `
* [**API Reference**](#api-reference)
* [**Integration**](#integration)`;
        break;
      case 'api':
        sections += `
* [**API Endpoints**](#api-endpoints)
* [**Authentication**](#authentication)
* [**Rate Limiting**](#rate-limiting)`;
        break;
      default:
        break;
    }
  }

  return sections;
};

export const generateReadmePrompt = async ({
  projectName,
  description,
  language,
  framework,
  repoParam,
  repoOwner,
  repoName,
  stars = 0,
  forks = 0,
  license,
  enabledPremiumSections = [],
  dependencies = {},
  devDependencies = {},
  pythonRequirements = [],
  projectType = 'web'
}: ReadmePromptParams): Promise<string> => {
  // Generate dependency badges based on project type
  const getDependencyBadges = async () => {
    const badgeStyles = {
      // ... existing styles ...
    };

    const checkBadgeExists = async (url: string) => {
      try {
        const response = await fetch(url);
        return response.ok;
      } catch {
        return false;
      }
    };

    let badges = '';
    
    if (language.toLowerCase() === 'javascript' || language.toLowerCase() === 'typescript') {
      const majorDeps = [
        'react', 'vue', 'angular', 'next', 'nuxt',
        'express', 'fastify', 'nest', 'electron',
        'react-native', 'expo', 'vite', 'webpack'
      ];
      
      const keyDeps = Object.keys(dependencies || {})
        .filter(dep => majorDeps.includes(dep))
        .slice(0, 10); 

      // Check each badge and filter out 404s
      const validBadges = await Promise.all(
        keyDeps.map(async dep => {
          const style = badgeStyles[dep] || { bg: '007ACC', logo: dep.toLowerCase(), text: 'white' };
          const badgeUrl = `https://img.shields.io/badge/-${dep}-${style.bg}?style=flat&logo=${style.logo}&logoColor=${style.text}`;
          const exists = await checkBadgeExists(badgeUrl);
          return exists ? `<img src="${badgeUrl}" alt="${dep}">` : null;
        })
      );

      badges = validBadges.filter(Boolean).join('\n    ');
    } else if (language.toLowerCase() === 'python') {
      const majorPackages = [
        'django', 'flask', 'fastapi', 'pytorch',
        'tensorflow', 'pandas', 'numpy', 'scikit-learn',
        'pytest', 'sqlalchemy'
      ];
      
      const keyPackages = pythonRequirements
        .map(req => req.split('==')[0])
        .filter(pkg => majorPackages.includes(pkg))
        .slice(0, 10);

      // Check each badge and filter out 404s
      const validBadges = await Promise.all(
        keyPackages.map(async pkg => {
          const style = badgeStyles[pkg] || { bg: '3776AB', logo: 'python', text: 'white' };
          const badgeUrl = `https://img.shields.io/badge/-${pkg}-${style.bg}?style=flat&logo=${style.logo}&logoColor=${style.text}`;
          const exists = await checkBadgeExists(badgeUrl);
          return exists ? `<img src="${badgeUrl}" alt="${pkg}">` : null;
        })
      );

      badges = validBadges.filter(Boolean).join('\n    ');
    }
    return badges;
  };

  // Generate the main prompt
  const generateContent = async () => {
    const badges = await getDependencyBadges();
    const defaultSections = getDefaultSections().split('\n')
      .map(section => section.trim())
      .filter(Boolean)
      .join('\n');
    const premiumSections = getPremiumSections(enabledPremiumSections, projectType)
      .split('\n')
      .map(section => section.trim())
      .filter(Boolean)
      .join('\n');

    return `<div align="center">
  <h1>${projectName}</h1>
  <h3><em>${description}</em></h3>

  <div>
    <img src="https://img.shields.io/badge/status-active-success.svg" alt="Status">
    <img src="https://img.shields.io/badge/${language}-${framework}-blue.svg" alt="Tech Stack">
    <img src="https://img.shields.io/github/license/${repoOwner}/${repoName}" alt="License">
    <img src="https://img.shields.io/github/stars/${repoOwner}/${repoName}" alt="Stars">
    <img src="https://img.shields.io/github/forks/${repoOwner}/${repoName}" alt="Forks">
  </div>

  <h3><em>Tools and Technologies</em></h3>
  <div>
    ${badges}
  </div>
</div>

## Table of Contents

${defaultSections}

${premiumSections}

Requirements:
- Keep the header centered and styled exactly as shown above
- Use proper markdown syntax with headers, code blocks, and formatting
- Include descriptive badges using shields.io
- DO NOT add emojis to section headers
- Make it comprehensive and professional looking
- Include code examples with syntax highlighting
- Make the content engaging and informative
- Include appropriate package manager commands based on the project type
- Add relevant configuration examples
- Include troubleshooting section if common issues exist

Make it look like a top-tier open source project README with all the bells and whistles!
IMPORTANT: DO NOT wrap the response in \`\`\`markdown\`\`\`. Return the raw markdown content only.`;
  };

  return generateContent();
}; 