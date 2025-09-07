import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Copy, Download, FileText, Settings, Sparkles, Eye, Edit, Code, Star, GitBranch, Loader2, Crown } from "lucide-react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/Header";
import { getProjectFromFirestore, saveProjectToFirestore, ProjectData as FirestoreProjectData, saveReadmeToFirestore, getReadmeFromFirestore, getReadmeTimeRemaining } from "@/lib/firestore";
import { analyzeRepositoryContent } from "@/lib/utils";
import { AnalysisPreview } from "@/components/ui/AnalysisPreview";
import { generateReadmePrompt } from "@/lib/prompts/readme-prompt";
import MarkdownPreview from '@uiw/react-markdown-preview';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';

interface ProjectData extends Omit<FirestoreProjectData, 'lastUpdated' | 'userId'> {
  name: string;
  description: string;
  language: string;
  framework: string;
  features: string[];
  installation: string;
  usage: string;
  contributing: boolean;
  license: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  pythonRequirements?: string[];
  projectType?: 'web' | 'mobile' | 'desktop' | 'cli' | 'library' | 'api';
}

const ReadmeGenerator = () => {
  const { 
    user, 
    userPreferences, 
    requestPremiumAccess, 
    checkPremiumVerification,
    signInWithGoogle,
    githubToken 
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const repoParam = searchParams.get('repo');
  const projectNameParam = searchParams.get('project');
  const typeParam = searchParams.get('type');

  // Add readme phase state
  type ReadmePhase = 'analyzing' | 'analysis_complete' | 'generating' | 'generated';
  const [readmePhase, setReadmePhase] = useState<ReadmePhase>('analyzing');

  const [projectData, setProjectData] = useState<ProjectData>({
    name: projectNameParam || "Project Name",
    description: "Project description will be loaded from repository analysis",
    language: "JavaScript",
    framework: "React",
    features: [],
    installation: "",
    usage: "",
    contributing: false,
    license: "MIT",
    dependencies: {},
    devDependencies: {},
    pythonRequirements: [],
    projectType: 'web'
  });

  const [activeTab, setActiveTab] = useState("preview");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [generatedReadme, setGeneratedReadme] = useState("");
  const [email, setEmail] = useState("");
  const [repoData, setRepoData] = useState<any>(null);
  const [readmeTimeRemaining, setReadmeTimeRemaining] = useState<number | null>(null);
  const [showExpirationWarning, setShowExpirationWarning] = useState(false);

  // Premium sections state
  const [premiumSections, setPremiumSections] = useState({
    features: false,
    projectStructure: false,
    projectIndex: false,
    roadmap: false,
    contribution: false,
    license: false,
    acknowledgements: false
  });

  // Add state for premium request button
  const [isPremiumRequesting, setIsPremiumRequesting] = useState(false);
  const [premiumCooldown, setPremiumCooldown] = useState(0);

  // Add state for original content
  const [originalReadme, setOriginalReadme] = useState("");
  
  // Styling transformation functions
  const applyHeaderAlignment = (content: string, alignment: string) => {
    // Find the centered div at the start and adjust its alignment
    return content.replace(
      /<div align="center">/,
      `<div align="${alignment}">`
    );
  };

  const applyTocStyle = (content: string, style: string) => {
    // Find the table of contents section and adjust its style
    const tocRegex = /## Table of Contents\n\n([^#]+)/;
    const tocMatch = content.match(tocRegex);
    
    if (tocMatch) {
      let tocContent = tocMatch[1];
      const lines = tocContent.trim().split('\n');
      
      const newLines = lines.map(line => {
        const trimmed = line.trim();
        switch (style) {
          case "bullets":
            return trimmed.replace(/[-\d.]\s+/, '• ');
          case "numbers":
            return trimmed.replace(/[-•]\s+/, `${lines.indexOf(line) + 1}. `);
          case "dashes":
            return trimmed.replace(/[•\d.]\s+/, '- ');
          default:
            return trimmed;
        }
      });
      
      return content.replace(
        tocRegex,
        `## Table of Contents\n\n${newLines.join('\n')}\n`
      );
    }
    
    return content;
  };

  const applyLogoVisibility = (content: string, show: boolean) => {
    const logoRegex = /!\[logo\]\([^)]+\)\n\n/;
    if (show) {
      if (!content.match(logoRegex)) {
        // Add logo if it doesn't exist and should be shown
        return content.replace(
          /<div align="[^"]+?">/,
          `<div align="${headerAlignment}">\n  ![logo](./public/logos/Logo.png)\n\n`
        );
      }
    } else {
      // Remove logo if it exists and shouldn't be shown
      return content.replace(logoRegex, '');
    }
    return content;
  };

  const applyEmojis = (content: string, add: boolean) => {
    const emojiMap: Record<string, string> = {
      'About': '📖',
      'Overview': '🔍',
      'Quickstart': '🚀',
      'Installation': '⚙️',
      'Features': '✨',
      'Usage': '💡',
      'Contributing': '🤝',
      'License': '📄',
      'Contact': '📧',
      'Support': '💪',
      'Documentation': '📚',
      'Testing': '🧪',
      'Deployment': '🚀',
      'Configuration': '⚙️',
      'Architecture': '🏗️',
      'Security': '🔒',
      'FAQ': '❓',
      'Changelog': '📝',
      'Credits': '👏',
      'Table of Contents': '📑'
    };

    return content.replace(/##\s+([^#\n]+)/g, (match, title) => {
      const trimmedTitle = title.trim();
      if (add) {
        const emoji = emojiMap[trimmedTitle];
        return emoji ? `## ${emoji} ${trimmedTitle}` : match;
      } else {
        return `## ${trimmedTitle.replace(/^[^\w\s]+ /, '')}`;
      }
    });
  };

  // Function to apply all styling
  const applyAllStyling = (content: string) => {
    let styledContent = content;
    styledContent = applyHeaderAlignment(styledContent, headerAlignment);
    styledContent = applyTocStyle(styledContent, tocStyle);
    styledContent = applyLogoVisibility(styledContent, generateLogo);
    styledContent = applyEmojis(styledContent, addEmojis);
    return styledContent;
  };

  // Effect to handle premium request cooldown
  useEffect(() => {
    const lastRequestTime = localStorage.getItem('lastPremiumRequestTime');
    if (lastRequestTime) {
      const updateCooldown = () => {
        const timeDiff = Date.now() - parseInt(lastRequestTime);
        if (timeDiff < 60000) {
          setPremiumCooldown(Math.ceil((60000 - timeDiff) / 1000));
        } else {
          setPremiumCooldown(0);
        }
      };

      updateCooldown();
      const interval = setInterval(updateCooldown, 1000);
      return () => clearInterval(interval);
    }
  }, []);

  // Effect to update Gemini prompt when premium sections change
  useEffect(() => {
    if (userPreferences.isPremium) {
      // Update enabled sections in the project data
      const enabledSections = Object.entries(premiumSections)
        .filter(([_, enabled]) => enabled)
        .map(([key]) => key);
      
      // This will be used in the Gemini prompt to include premium sections
      console.log('Enabled premium sections:', enabledSections);
    }
  }, [premiumSections, userPreferences.isPremium]);

  // Add effect to check README expiration
  useEffect(() => {
    const checkReadmeExpiration = async () => {
      if (!user || !projectData.name) return;
      
      const timeRemaining = await getReadmeTimeRemaining(user.uid, projectData.name);
      setReadmeTimeRemaining(timeRemaining);
      
      // Show warning when less than 1 hour remaining
      setShowExpirationWarning(timeRemaining !== null && timeRemaining < 3600000);
    };

    // Check initially and every minute
    checkReadmeExpiration();
    const interval = setInterval(checkReadmeExpiration, 60000);
    return () => clearInterval(interval);
  }, [user, projectData.name]);

  // Format time remaining
  const formatTimeRemaining = (ms: number) => {
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    return `${hours}h ${minutes}m`;
  };

  // Styling options
  const [headerAlignment, setHeaderAlignment] = useState("center");
  const [tocStyle, setTocStyle] = useState("bullets");
  const [generateLogo, setGenerateLogo] = useState(false);
  const [addEmojis, setAddEmojis] = useState(false);

  useEffect(() => {
    const loadProject = async () => {
      if (!user) {
        toast.error("Please sign in to access projects");
        navigate('/login');
        return;
      }

      // For repo URLs, extract the repo name properly
      const repoName = repoParam?.split('/')[1];
      
      try {
        if (repoParam) {
          setReadmePhase('analyzing');
          // Try to load from Firestore first using the repo name
          try {
            const savedProject = await getProjectFromFirestore(user.uid, repoName);
            
            if (savedProject) {
              setProjectData({
                name: savedProject.name,
                description: savedProject.description,
                language: savedProject.language,
                framework: savedProject.framework,
                features: savedProject.features,
                installation: savedProject.installation,
                usage: savedProject.usage,
                contributing: savedProject.contributing,
                license: savedProject.license,
                dependencies: savedProject.dependencies || {},
                devDependencies: savedProject.devDependencies || {},
                pythonRequirements: savedProject.pythonRequirements || [],
                projectType: savedProject.projectType || 'web'
              });

              // Try to load existing README
              const existingReadme = await getReadmeFromFirestore(user.uid, repoName);
              if (existingReadme) {
                setGeneratedReadme(existingReadme.content);
                setReadmePhase('generated');
              } else {
                setReadmePhase('analysis_complete');
              }

              toast.success("Project loaded from saved data!");
              return;
            }
          } catch (error) {
            console.error('Error checking Firestore:', error);
            // Continue to GitHub analysis if Firestore check fails
          }

          // If not found in Firestore or Firestore check failed, analyze from GitHub
          await analyzeRepository();
        } else if (projectNameParam) {
          setReadmePhase('analyzing');
          // Direct project name lookup in Firestore
          const savedProject = await getProjectFromFirestore(user.uid, projectNameParam);
          
          if (savedProject) {
            setProjectData({
              name: savedProject.name,
              description: savedProject.description,
              language: savedProject.language,
              framework: savedProject.framework,
              features: savedProject.features,
              installation: savedProject.installation,
              usage: savedProject.usage,
              contributing: savedProject.contributing,
              license: savedProject.license,
              dependencies: savedProject.dependencies || {},
              devDependencies: savedProject.devDependencies || {},
              pythonRequirements: savedProject.pythonRequirements || [],
              projectType: savedProject.projectType || 'web'
            });

            // Try to load existing README
            const existingReadme = await getReadmeFromFirestore(user.uid, projectNameParam);
            if (existingReadme) {
              setGeneratedReadme(existingReadme.content);
              setReadmePhase('generated');
            } else {
              setReadmePhase('analysis_complete');
            }

            toast.success("Project loaded from saved data!");
          } else {
            toast.error("Project not found");
            setReadmePhase('analysis_complete');
          }
        }
      } catch (error) {
        console.error('Error in loadProject:', error);
        toast.error("Failed to load project");
        setReadmePhase('analysis_complete');
      }
    };

    loadProject();
  }, [projectNameParam, repoParam, user]);

  const handleAnalysisComplete = () => {
    // Show toasts in sequence
    toast.success("Project created successfully!");
    setTimeout(() => {
      toast.success("Analysis complete!");
      setReadmePhase('analysis_complete');
    }, 1000);
  };

  const analyzeRepository = async () => {
    if (!repoParam || !user) return;
    
    setReadmePhase('analyzing');
    try {
      // Prepare headers for GitHub API
      const headers: HeadersInit = {
        'Accept': 'application/vnd.github.v3+json'
      };
      if (githubToken) {
        headers['Authorization'] = `Bearer ${githubToken}`;
      }

      // Fetch repository info
      const repoResponse = await fetch(
        `https://api.github.com/repos/${repoParam}`,
        { headers }
      );

      if (!repoResponse.ok) {
        if (repoResponse.status === 403) {
          const resetTime = repoResponse.headers.get('X-RateLimit-Reset');
          if (resetTime) {
            const waitTime = Math.ceil((parseInt(resetTime) * 1000 - Date.now()) / 1000);
            toast.error(`Rate limit reached. Please try again in ${waitTime} seconds.`);
          } else {
            toast.error('Rate limit reached. Please try again in 30 seconds.');
          }
          throw new Error('Rate limit exceeded');
        }
        throw new Error('Repository not found');
      }
      
      const repoInfo = await repoResponse.json();
      
      // Fetch repository contents recursively
      const contentsResponse = await fetch(
        `https://api.github.com/repos/${repoParam}/contents`,
        { headers }
      );
      const contents = contentsResponse.ok ? await contentsResponse.json() : [];
      
      // Fetch package.json if exists
      let packageJson = null;
      try {
        const packageResponse = await fetch(
          `https://api.github.com/repos/${repoParam}/contents/package.json`,
          { headers }
        );
        if (packageResponse.ok) {
          const packageData = await packageResponse.json();
          packageJson = JSON.parse(atob(packageData.content));
        }
      } catch (e) {
        // package.json doesn't exist or is not accessible
      }

      // Analyze the repository structure and content
      const analysis = await analyzeRepositoryContent(repoInfo, contents, packageJson);
      
      const newProjectData = {
        name: repoInfo.name,
        description: repoInfo.description || "No description available",
        language: repoInfo.language || "Unknown",
        framework: analysis.framework,
        features: analysis.features,
        installation: analysis.installation,
        usage: analysis.usage,
        contributing: !!repoInfo.has_issues,
        license: repoInfo.license?.name || "MIT",
        repoUrl: repoParam,
        dependencies: analysis.dependencies || {},
        devDependencies: analysis.devDependencies || {},
        pythonRequirements: analysis.pythonRequirements || [],
        projectType: analysis.projectType || 'web'
      };

      setRepoData(repoInfo);
      setProjectData(newProjectData);

      // Save to Firestore
      await saveProjectToFirestore(user.uid, repoInfo.name, {
        ...newProjectData,
        lastUpdated: new Date(),
        userId: user.uid
      });
      
      // Don't set readmePhase here - it will be set after analysis preview completes
    } catch (error) {
      console.error('Error analyzing repository:', error);
      if (error instanceof Error && error.message === 'Rate limit exceeded') {
        // Toast already shown for rate limit
      } else {
        toast.error("Failed to analyze repository. Please check the URL and try again.");
      }
      setReadmePhase('analysis_complete');
    }
  };

  const handleInputChange = async (field: keyof ProjectData, value: any) => {
    const newProjectData = {
      ...projectData,
      [field]: value
    };
    setProjectData(newProjectData);

    // Save changes to Firestore if user is logged in
    if (user) {
      try {
        await saveProjectToFirestore(user.uid, newProjectData.name, {
          ...newProjectData,
          lastUpdated: new Date(),
          userId: user.uid
        });
      } catch (error) {
        console.error('Error saving project changes:', error);
        // Don't show error toast here to avoid spamming the user during typing
      }
    }
  };

  // Update styling effect
  useEffect(() => {
    if (originalReadme) {
      setGeneratedReadme(applyAllStyling(originalReadme));
    }
  }, [headerAlignment, tocStyle, generateLogo, addEmojis]);

  // Modify generateReadme to store original content
  const generateReadme = async () => {
    setReadmePhase('generating');
    
    try {
      const repoOwner = repoParam?.split('/')[0] || 'user';
      const repoName = repoParam?.split('/')[1] || projectData.name;
      
      // Build premium sections for the prompt
      const enabledPremiumSections: string[] = userPreferences.isPremium 
        ? Object.entries(premiumSections)
            .filter(([_, enabled]) => enabled)
            .map(([key]) => {
              // Convert camelCase to Title Case
              return key.replace(/([A-Z])/g, ' $1').trim().split(' ').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
              ).join(' ');
            })
        : [];

      const prompt = await generateReadmePrompt({
        projectName: projectData.name,
        description: projectData.description,
        language: projectData.language,
        framework: projectData.framework,
        repoParam,
        repoOwner,
        repoName,
        stars: repoData?.stargazers_count || 0,
        forks: repoData?.forks_count || 0,
        license: projectData.license,
        enabledPremiumSections,
        dependencies: projectData.dependencies || {},
        devDependencies: projectData.devDependencies || {},
        pythonRequirements: projectData.pythonRequirements || [],
        projectType: projectData.projectType || 'web'
      });

      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': import.meta.env.VITE_GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }]
        })
      });

      if (!response.ok) {
        let errorMessage = 'Failed to generate README';
        
        if (response.status === 503) {
          errorMessage = 'Service is temporarily unavailable. This could be due to rate limiting or high traffic. Please try again in a few minutes.';
        } else if (response.status === 401 || response.status === 403) {
          errorMessage = 'Invalid API key. Please check your Gemini API key configuration.';
        }
        
        if (response.status === 503) {
          // Add a delay before throwing to prevent rapid retries
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
        
        throw new Error(errorMessage);
      }

      const data = await response.json();
      let readmeContent = data.candidates?.[0]?.content?.parts?.[0]?.text || "Failed to generate README";
      
      // Remove any ```markdown and ``` tags that might be in the response
      readmeContent = readmeContent.replace(/```markdown\n/g, '').replace(/```\n/g, '').replace(/```/g, '');
      
      // Store original content
      setOriginalReadme(readmeContent);
      
      // Apply initial styling
      const styledContent = applyAllStyling(readmeContent);
      
      // Save README to Firestore with expiration
      if (user) {
        await saveReadmeToFirestore(user.uid, projectData.name, styledContent);
        const timeRemaining = await getReadmeTimeRemaining(user.uid, projectData.name);
        setReadmeTimeRemaining(timeRemaining);
      }

      setGeneratedReadme(styledContent);
      setReadmePhase('generated');
      toast.success("README generated successfully!");
      
    } catch (error) {
      console.error('Error generating README:', error);
      toast.error(error instanceof Error ? error.message : "Failed to generate README. Please try again.");
      setReadmePhase('analysis_complete');
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(generatedReadme);
    toast.success("README copied to clipboard!");
  };

  const downloadReadme = () => {
    const blob = new Blob([generatedReadme], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'README.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("README downloaded!");
  };

  const handleEarlyAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000));
    toast.success("Thank you! You've been added to our premium early access list.");
    setEmail("");
  };

  // Wrap premium request handler
  const handlePremiumRequest = async () => {
    setIsPremiumRequesting(true);
    try {
      await requestPremiumAccess();
    } finally {
      setIsPremiumRequesting(false);
    }
  };

  // Add regenerate function
  const handleRegenerate = async () => {
    if (!user || !projectData.name) {
      toast.error("Please sign in to regenerate README");
      return;
    }

    setIsGenerating(true);
    await generateReadme();
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <div className="container max-w-7xl mx-auto px-4 py-8 mt-16">
        {repoParam && (
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">README Generator</h1>
              <p className="text-muted-foreground">
                Generating documentation for <code className="bg-surface-elevated px-2 py-1 rounded">{repoParam}</code>
              </p>
            </div>
            <Link to="/dashboard" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboard
            </Link>
          </div>
        )}
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left Sidebar - Configuration */}
          <div className="space-y-6">
            {/* Project Info */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-lg">{projectData.name}</CardTitle>
                  <Badge variant="secondary">{projectData.language}</Badge>
                </div>
                <CardDescription className="line-clamp-3">{projectData.description}</CardDescription>
                {repoData && (
                  <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
                    <div className="flex items-center gap-1">
                      <Star className="w-3 h-3" />
                      {repoData.stargazers_count}
                    </div>
                    <div className="flex items-center gap-1">
                      <GitBranch className="w-3 h-3" />
                      {repoData.forks_count}
                    </div>
                    <span>Updated {new Date(repoData.updated_at).toLocaleDateString()}</span>
                  </div>
                )}
              </CardHeader>
            </Card>

            {/* Generate/Regenerate Button */}
            {readmeTimeRemaining === null ? (
              <Button 
                onClick={generateReadme} 
                disabled={isGenerating}
                className="w-full bg-primary hover:bg-primary/90 h-12 text-base"
              >
                {isGenerating ? (
                  <>
                    <Sparkles className="w-5 h-5 mr-2 animate-spin" />
                    Generating README...
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 mr-2" />
                    Generate README
                  </>
                )}
              </Button>
            ) : (
              <Button 
                onClick={handleRegenerate} 
                disabled={isGenerating}
                className="w-full bg-primary hover:bg-primary/90 h-12 text-base"
              >
                {isGenerating ? (
                  <>
                    <Sparkles className="w-5 h-5 mr-2 animate-spin" />
                    Regenerating README...
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 mr-2" />
                    Regenerate README
                  </>
                )}
              </Button>
            )}

            {/* Expiration Warning */}
            {showExpirationWarning && readmeTimeRemaining !== null && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
                <h4 className="font-medium text-yellow-500 mb-2">README Expiring Soon!</h4>
                <p className="text-sm text-muted-foreground">
                  Your README will expire in {formatTimeRemaining(readmeTimeRemaining)}. 
                  Click 'Regenerate' to create a new one.
                </p>
              </div>
            )}

            {/* Time Remaining Indicator */}
            {readmeTimeRemaining !== null && !showExpirationWarning && (
              <div className="text-sm text-muted-foreground text-center">
                README expires in {formatTimeRemaining(readmeTimeRemaining)}
              </div>
            )}

            {/* Customize README */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardHeader>
                <CardTitle className="text-lg">Customize README</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Default Sections */}
                <div>
                  <h4 className="font-medium mb-3">Default Sections</h4>
                  <p className="text-sm text-muted-foreground mb-4">
                    These sections are always included in your README
                  </p>
                  
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-sm">Header</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Table of Contents</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Overview</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Quickstart</span>
                    </div>
                  </div>
                </div>

                {/* Styling Options */}
                <div>
                  <h3 className="font-semibold text-lg mb-3">Styling</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Customize the visual appearance of your README
                  </p>
                  
                  <div className="space-y-4">
                    <div>
                      <Label className="text-sm">Header Alignment</Label>
                      <div className="flex gap-2 mt-2">
                        {["left", "center", "right"].map((align) => (
                          <Button
                            key={align}
                            variant={headerAlignment === align ? "default" : "outline"}
                            size="sm"
                            onClick={() => setHeaderAlignment(align)}
                            className="flex-1 capitalize"
                          >
                            {align}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <Label className="text-sm">Table of Contents Style</Label>
                      <Select value={tocStyle} onValueChange={setTocStyle}>
                        <SelectTrigger className="mt-2">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="bullets">• Bullets</SelectItem>
                          <SelectItem value="numbers">1. Numbers</SelectItem>
                          <SelectItem value="dashes">- Dashes</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Generate Logo</Label>
                        <Switch checked={generateLogo} onCheckedChange={setGenerateLogo} />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Add Emojis to Headings</Label>
                        <Switch checked={addEmojis} onCheckedChange={setAddEmojis} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Premium Sections */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Crown className="w-5 h-5 text-yellow-500" />
                    <h4 className="font-medium">Premium Status</h4>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">
                    {userPreferences.isPremium 
                      ? "Customize your premium README sections"
                      : "Upgrade to access premium features"}
                  </p>
                  
                  <div className="space-y-3">
                    {Object.entries(premiumSections).map(([key, enabled]) => (
                      <div key={key} className={`flex items-center justify-between ${!userPreferences.isPremium ? 'opacity-50' : ''}`}>
                          <span className="text-sm capitalize">
                            {key.replace(/([A-Z])/g, ' $1').trim()}
                          </span>
                        <Switch 
                          checked={enabled} 
                          onCheckedChange={(checked) => {
                            if (userPreferences.isPremium) {
                              setPremiumSections(prev => ({
                                ...prev,
                                [key]: checked
                              }));
                            } else {
                              toast.error('Please upgrade to premium to enable this feature');
                            }
                          }}
                          disabled={!userPreferences.isPremium}
                        />
                      </div>
                    ))}
                  </div>

                  {!userPreferences.isPremium && (
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button 
                          className="w-full mt-4 bg-yellow-500 hover:bg-yellow-600 text-black" 
                          size="sm"
                        >
                          <Crown className="w-4 h-4 mr-2" />
                          Upgrade to Premium
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="bg-surface-elevated border-border-subtle">
                        <DialogHeader>
                          <DialogTitle className="flex items-center gap-2">
                            <Crown className="w-5 h-5 text-yellow-500" />
                            Premium Features
                          </DialogTitle>
                          <DialogDescription>
                            Get access to premium README sections and advanced customization options.
                          </DialogDescription>
                        </DialogHeader>
                        
                        <div className="space-y-4">
                          {!user?.email ? (
                            <div className="text-center py-4">
                              <p className="text-sm text-muted-foreground mb-2">
                                Please sign in with an email account to request premium access
                              </p>
                              <Button onClick={signInWithGoogle} variant="outline">
                                Sign in with Google
                              </Button>
                            </div>
                          ) : userPreferences.premiumRequestSent ? (
                            <div className="space-y-4">
                              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
                                <h4 className="font-medium text-yellow-500 mb-2">Verification Email Sent!</h4>
                                <p className="text-sm text-muted-foreground">
                                  Please check your email and verify your account to enable premium features.
                                </p>
                              </div>
                              <Button 
                                onClick={checkPremiumVerification} 
                                className="w-full"
                                variant="outline"
                              >
                                Check Verification Status
                              </Button>
                            </div>
                          ) : (
                            <>
                              <div className="bg-background rounded-lg p-4 border border-border-subtle">
                                <h4 className="font-medium mb-2">Premium Features Include:</h4>
                                <ul className="text-sm text-muted-foreground space-y-1">
                                  <li>• ✨ Features showcase</li>
                                  <li>• 🏗️ Project structure</li>
                                  <li>• 📋 Project index</li>
                                  <li>• 🗺️ Roadmap timeline</li>
                                  <li>• 🤝 Contribution guidelines</li>
                                  <li>• 📄 License details</li>
                                  <li>• 🙏 Acknowledgements</li>
                                </ul>
                              </div>
                              
                              <Button 
                                onClick={handlePremiumRequest}
                                className="w-full bg-yellow-500 hover:bg-yellow-600 text-black"
                                disabled={isPremiumRequesting || premiumCooldown > 0}
                              >
                                <Crown className="w-4 h-4 mr-2" />
                                {isPremiumRequesting ? (
                                  <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Sending Verification...
                                  </>
                                ) : premiumCooldown > 0 ? (
                                  `Wait ${premiumCooldown}s to resend`
                                ) : (
                                  "Request Premium Access"
                                )}
                              </Button>
                            </>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-2">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
              <TabsList className="bg-surface-elevated border border-border-subtle">
                <TabsTrigger value="preview" className="flex items-center gap-2">
                  <Eye className="w-4 h-4" />
                  Preview
                </TabsTrigger>
                <TabsTrigger value="edit" className="flex items-center gap-2">
                  <Edit className="w-4 h-4" />
                  Edit
                </TabsTrigger>
              </TabsList>

              <TabsContent value="preview" className="space-y-0">
                <Card className="bg-surface-elevated border-border-subtle min-h-[600px]">
                  <CardHeader className="border-b border-border-subtle flex flex-row items-center justify-between">
                    <CardTitle className="text-lg">README Preview</CardTitle>
                    {generatedReadme && !isAnalyzing && (
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={copyToClipboard}>
                          <Copy className="w-4 h-4 mr-2" />
                          Copy
                        </Button>
                        <Button variant="outline" size="sm" onClick={downloadReadme}>
                          <Download className="w-4 h-4 mr-2" />
                          Download
                        </Button>
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="p-6">
                      {readmePhase === 'analyzing' && repoParam && (
                        <AnalysisPreview 
                          isOpen={true} 
                          repoName={repoParam} 
                          onClose={() => {}}
                          inline={true}
                          onAnalysisComplete={handleAnalysisComplete}
                        />
                      )}
                      
                      {readmePhase === 'analysis_complete' && (
                        <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                          <FileText className="h-12 w-12 text-muted-foreground" />
                          <div className="space-y-2">
                            <h3 className="text-lg font-semibold">Ready to Generate</h3>
                            <p className="text-sm text-muted-foreground">
                              Analysis complete. Click Generate to create your README.
                            </p>
                          </div>
                        </div>
                      )}

                      {readmePhase === 'generating' && (
                        <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                          <Loader2 className="h-12 w-12 animate-spin text-primary" />
                          <div className="space-y-2">
                            <h3 className="text-lg font-semibold">Generating README</h3>
                            <p className="text-sm text-muted-foreground">
                              Creating your perfect README file...
                            </p>
                          </div>
                        </div>
                      )}

                      {readmePhase === 'generated' && generatedReadme && (
                        <div className="prose prose-slate dark:prose-invert max-w-none">
                          <MarkdownPreview 
                            source={generatedReadme} 
                            style={{ 
                              backgroundColor: 'transparent',
                              color: 'inherit'
                            }}
                            rehypePlugins={[
                              rehypeRaw,
                              [rehypeSanitize],
                              [rehypeHighlight, { ignoreMissing: true }]
                            ]}
                          />
                        </div>
                      )}
                    </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="edit" className="space-y-0">
                <Card className="bg-surface-elevated border-border-subtle min-h-[600px]">
                  <CardHeader className="border-b border-border-subtle">
                    <CardTitle className="text-lg">Edit README</CardTitle>
                  </CardHeader>
                  <CardContent className="p-6">
                    <Textarea
                      value={generatedReadme}
                      onChange={(e) => setGeneratedReadme(e.target.value)}
                      placeholder="Your generated README will appear here for editing..."
                      className="min-h-[500px] font-mono text-sm bg-background border-border-subtle"
                    />
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReadmeGenerator;