import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink, Star, GitBranch, Clock, Users, Code, Github, Globe, FileText, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/Header";
import { getUserProjects, ProjectData, saveProjectToFirestore, deleteProject, deleteAllProjects } from "@/lib/firestore";
import { analyzeRepositoryContent } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Crown } from "lucide-react";
import { GitHubGraph } from "@/components/ui/github-graph";

const Dashboard = () => {
  const { 
    user, 
    isGithubUser, 
    githubToken, 
    userPreferences, 
    updateUserPreferences,
    requestPremiumAccess 
  } = useAuth();
  const [repositories, setRepositories] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [savedProjects, setSavedProjects] = useState<ProjectData[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [reanalyzingAll, setReanalyzingAll] = useState(false);
  const [reanalyzingProject, setReanalyzingProject] = useState<string | null>(null);
  const [deletingProject, setDeletingProject] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [githubUsername, setGithubUsername] = useState<string | null>(null);
  const [githubEmail, setGithubEmail] = useState<string | null>(null);

  const fetchGithubUserData = useCallback(async () => {
    try {
      const response = await fetch('https://api.github.com/user', {
        headers: {
          'Authorization': `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setGithubUsername(data.login);
        setGithubEmail(data.email);
      } else {
        console.error('Failed to fetch GitHub user data');
      }
    } catch (error) {
      console.error('Error fetching GitHub user data:', error);
    }
  }, [githubToken]);

  useEffect(() => {
    if (isGithubUser && githubToken) {
      fetchGithubUserData();
    }
  }, [isGithubUser, githubToken, fetchGithubUserData]);

  useEffect(() => {
    if (user) {
      fetchSavedProjects();
      if (isGithubUser) {
      fetchGitHubRepositories();
      }
    }
  }, [isGithubUser, user]);

  const fetchSavedProjects = async () => {
    if (!user) return;
    setLoadingProjects(true);
    try {
      const projects = await getUserProjects(user.uid);
      setSavedProjects(projects.sort((a, b) => b.lastUpdated.getTime() - a.lastUpdated.getTime()));
    } catch (error) {
      console.error('Error fetching saved projects:', error);
      toast.error('Failed to fetch saved projects');
    } finally {
      setLoadingProjects(false);
    }
  };

  const fetchGitHubRepositories = async () => {
    setLoading(true);
    try {
      if (!githubToken) {
        toast.error('GitHub access token not found. Please try logging out and logging in again.');
        return;
      }

      // Include private repos in the query if enabled
      const visibility = userPreferences.enablePrivateRepos ? 'all' : 'public';
      const response = await fetch(`https://api.github.com/user/repos?sort=updated&per_page=10&visibility=${visibility}&affiliation=owner`, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'Authorization': `token ${githubToken}`
        }
      });

      if (response.status === 401) {
        toast.error('GitHub token expired. Please log out and log in again to refresh your access.');
        return;
      }

      if (response.ok) {
        const repos = await response.json();
        setRepositories(repos
          .filter((repo: any) => userPreferences.enablePrivateRepos ? true : !repo.private)
          .map((repo: any) => ({
          name: repo.name,
          full_name: repo.full_name,
          language: repo.language || 'Unknown',
          description: repo.description || 'No description available',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          updatedAt: new Date(repo.updated_at).toLocaleDateString(),
          private: repo.private,
          html_url: repo.html_url
        })));
      } else {
        throw new Error(`GitHub API error: ${response.status}`);
      }
    } catch (error) {
      console.error('Error fetching repositories:', error);
      toast.error('Failed to fetch repositories. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrivateReposToggle = async () => {
    if (!userPreferences.isPremium && !userPreferences.enablePrivateRepos) {
      toast.error('Premium subscription required to access private repositories');
      return;
    }
    await updateUserPreferences({ enablePrivateRepos: !userPreferences.enablePrivateRepos });
    // Refetch repositories with new settings
    fetchGitHubRepositories();
  };

  const handleCreateDocumentation = (repo: any) => {
    // Navigate to README generator with repository data
    window.location.href = `/readme?repo=${encodeURIComponent(repo.full_name)}&type=github`;
  };

  const handlePublicRepoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl) return;
    
    // Extract repo info from URL
    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (match) {
      const [, owner, repo] = match;
      window.location.href = `/readme?repo=${encodeURIComponent(`${owner}/${repo}`)}&type=public`;
    } else {
      toast.error('Please enter a valid GitHub repository URL');
    }
  };

  const handleViewProject = (projectName: string) => {
    window.location.href = `/readme?project=${encodeURIComponent(projectName)}`;
  };

  const analyzeGithubRepo = async (repoFullName: string) => {
    try {
      // Fetch repository info
      const repoResponse = await fetch(`https://api.github.com/repos/${repoFullName}`);
      if (!repoResponse.ok) throw new Error('Repository not found');
      
      const repoInfo = await repoResponse.json();
      
      // Fetch repository contents recursively
      const contentsResponse = await fetch(`https://api.github.com/repos/${repoFullName}/contents`);
      const contents = contentsResponse.ok ? await contentsResponse.json() : [];
      
      // Fetch package.json if exists
      let packageJson = null;
      try {
        const packageResponse = await fetch(`https://api.github.com/repos/${repoFullName}/contents/package.json`);
        if (packageResponse.ok) {
          const packageData = await packageResponse.json();
          packageJson = JSON.parse(atob(packageData.content));
        }
      } catch (e) {
        // package.json doesn't exist or is not accessible
      }

      // Analyze the repository structure and content
      const analysis = await analyzeRepositoryContent(repoInfo, contents, packageJson);
      
      return {
        name: repoInfo.name,
        description: repoInfo.description || "No description available",
        language: repoInfo.language || "Unknown",
        framework: analysis.framework,
        features: analysis.features,
        installation: analysis.installation,
        usage: analysis.usage,
        contributing: !!repoInfo.has_issues,
        license: repoInfo.license?.name || "MIT",
        repoUrl: repoFullName
      };
    } catch (error) {
      console.error('Error analyzing repository:', error);
      throw error;
    }
  };

  const handleReanalyzeProject = async (project: ProjectData) => {
    if (!user || !project.repoUrl) return;
    
    setReanalyzingProject(project.name);
    try {
      const updatedProject = await analyzeGithubRepo(project.repoUrl);
      await saveProjectToFirestore(user.uid, project.name, {
        ...updatedProject,
        lastUpdated: new Date(),
        userId: user.uid
      });
      
      // Update the project in the local state
      setSavedProjects(prev => prev.map(p => 
        p.name === project.name 
          ? { ...updatedProject, lastUpdated: new Date(), userId: user.uid }
          : p
      ));
      
      toast.success(`Successfully reanalyzed ${project.name}`);
    } catch (error) {
      console.error('Error reanalyzing project:', error);
      toast.error(`Failed to reanalyze ${project.name}`);
    } finally {
      setReanalyzingProject(null);
    }
  };

  const handleReanalyzeAll = async () => {
    if (!user) return;
    
    setReanalyzingAll(true);
    try {
      const projectsToReanalyze = savedProjects.filter(project => project.repoUrl);
      let successCount = 0;
      let failCount = 0;

      for (const project of projectsToReanalyze) {
        try {
          const updatedProject = await analyzeGithubRepo(project.repoUrl!);
          await saveProjectToFirestore(user.uid, project.name, {
            ...updatedProject,
            lastUpdated: new Date(),
            userId: user.uid
          });
          successCount++;
        } catch (error) {
          console.error(`Error reanalyzing ${project.name}:`, error);
          failCount++;
        }
      }

      // Refresh the projects list
      await fetchSavedProjects();
      
      if (failCount === 0) {
        toast.success(`Successfully reanalyzed all ${successCount} projects`);
      } else {
        toast.warning(`Reanalyzed ${successCount} projects, ${failCount} failed`);
      }
    } catch (error) {
      console.error('Error reanalyzing all projects:', error);
      toast.error('Failed to reanalyze projects');
    } finally {
      setReanalyzingAll(false);
    }
  };

  const handleDeleteProject = async (project: ProjectData) => {
    if (!user) return;
    
    setDeletingProject(project.name);
    try {
      const success = await deleteProject(user.uid, project.name);
      if (success) {
        setSavedProjects(prev => prev.filter(p => p.name !== project.name));
        toast.success(`Successfully deleted ${project.name}`);
      } else {
        throw new Error('Failed to delete project');
      }
    } catch (error) {
      console.error('Error deleting project:', error);
      toast.error(`Failed to delete ${project.name}`);
    } finally {
      setDeletingProject(null);
    }
  };

  const handleDeleteAllProjects = async () => {
    if (!user) return;
    
    setDeletingAll(true);
    try {
      const success = await deleteAllProjects(user.uid);
      if (success) {
        setSavedProjects([]);
        toast.success('Successfully deleted all projects');
      } else {
        throw new Error('Failed to delete all projects');
      }
    } catch (error) {
      console.error('Error deleting all projects:', error);
      toast.error('Failed to delete all projects');
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <div className="container max-w-7xl mx-auto px-4 py-8 mt-16">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">
            Welcome back, {isGithubUser ? `@${githubUsername || '...'}` : (user?.displayName || 'User')}!
          </h1>
          <p className="text-muted-foreground">
            Manage your Dox and GitHub repos
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-8">
            {/* Saved Projects Section */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-xl flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Your Dox
                </CardTitle>
                <div className="flex items-center gap-2">
                  {savedProjects.length > 0 && (
                    <AlertDialog>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="outline" 
                                size="sm"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                disabled={deletingAll || loadingProjects}
                              >
                                <Trash2 className={`w-4 h-4 ${deletingAll ? 'animate-spin' : ''}`} />
                              </Button>
                            </AlertDialogTrigger>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Delete all projects</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete All Projects</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete all your Dox? This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={handleDeleteAllProjects}>Delete All</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  {savedProjects.some(project => project.repoUrl) && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={handleReanalyzeAll}
                            disabled={reanalyzingAll || loadingProjects}
                          >
                            <RefreshCw className={`w-4 h-4 ${reanalyzingAll ? 'animate-spin' : ''}`} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Reanalyze all projects</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {loadingProjects ? (
                  <div className="text-center py-8">
                    <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto"></div>
                    <p className="mt-2 text-muted-foreground">Loading projects...</p>
                  </div>
                ) : savedProjects.length > 0 ? (
                  <div className="grid gap-4">
                    {savedProjects.map((project) => (
                      <Card key={project.name} className="bg-background border-border-subtle p-4">
                        <div className="flex justify-between items-start mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-lg">{project.name}</h3>
                              <Badge variant="secondary" className="text-xs">{project.language}</Badge>
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Framework: {project.framework}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <AlertDialog>
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <AlertDialogTrigger asChild>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                        disabled={deletingProject === project.name}
                                      >
                                        <Trash2 className={`w-4 h-4 ${deletingProject === project.name ? 'animate-spin' : ''}`} />
                                      </Button>
                                    </AlertDialogTrigger>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Delete project</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete {project.name}</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to delete this Dox? This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDeleteProject(project)}>Delete</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                            {project.repoUrl && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => handleReanalyzeProject(project)}
                                      disabled={reanalyzingProject === project.name || reanalyzingAll}
                                    >
                                      <RefreshCw className={`w-4 h-4 ${reanalyzingProject === project.name ? 'animate-spin' : ''}`} />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Reanalyze project</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button 
                                    size="sm" 
                                    className="bg-primary hover:bg-primary/90"
                                    onClick={() => handleViewProject(project.name)}
                                  >
                                    <FileText className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>View Documentation</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                  </div>
                </div>
                
                        <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{project.description}</p>
                        
                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Last updated: {project.lastUpdated.toLocaleDateString()}
                          </div>
                          {project.repoUrl && (
                            <a 
                              href={`https://github.com/${project.repoUrl}`}
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 hover:text-primary"
                            >
                              <ExternalLink className="w-3 h-3" />
                              View on GitHub
                            </a>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No documentation projects yet</p>
                    <p className="text-sm text-muted-foreground mt-2">
                      Create your first project by selecting a repository below or entering a public repository URL
                    </p>
                </div>
                )}
              </CardContent>
            </Card>

            {/* GitHub Repositories Section */}
            {isGithubUser && (
              <Card className="bg-surface-elevated border-border-subtle">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="flex items-center gap-4">
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Github className="w-5 h-5" />
                    Your GitHub Repositories
                  </CardTitle>
                    {userPreferences.isPremium && (
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={userPreferences.enablePrivateRepos}
                          onCheckedChange={handlePrivateReposToggle}
                          disabled={loading}
                        />
                        <Label className="text-sm">Include Private Repos</Label>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="text-center py-8">
                      <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto"></div>
                      <p className="mt-2 text-muted-foreground">Loading repositories...</p>
                    </div>
                  ) : repositories.length > 0 ? (
                    <div className="grid gap-4">
                      {repositories.map((repo, index) => (
                        <Card key={index} className="bg-background border-border-subtle p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <h3 className="font-semibold text-lg">{repo.name}</h3>
                                {repo.private && (
                                  <Badge variant="outline" className="text-xs">Private</Badge>
                                )}
                                <Badge variant="secondary" className="text-xs">{repo.language}</Badge>
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {repo.description}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                            <Button 
                                      variant="outline"
                              size="sm" 
                              onClick={() => handleCreateDocumentation(repo)}
                            >
                                      <FileText className="w-4 h-4" />
                            </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Create Documentation</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Star className="w-3 h-3" />
                              {repo.stars}
                            </div>
                            <div className="flex items-center gap-1">
                              <GitBranch className="w-3 h-3" />
                              {repo.forks}
                            </div>
                            <div className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {repo.updatedAt}
                            </div>
                            <a 
                              href={repo.html_url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 hover:text-primary"
                            >
                              <ExternalLink className="w-3 h-3" />
                              View on GitHub
                            </a>
                          </div>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Github className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No repositories found</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Public Repository Documentation Section */}
            {isGithubUser && (
              <Card className="bg-surface-elevated border-border-subtle">
                <CardHeader>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Globe className="w-5 h-5" />
                    Public Repository Documentation
                  </CardTitle>
                  <CardDescription>
                    Enter any public GitHub repository URL to generate comprehensive documentation
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handlePublicRepoSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="repoUrl">GitHub Repository URL</Label>
                      <Input
                        id="repoUrl"
                        type="url"
                        placeholder="https://github.com/username/repository-name"
                        value={repoUrl}
                        onChange={(e) => setRepoUrl(e.target.value)}
                        className="bg-background border-border-subtle"
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full bg-primary hover:bg-primary/90">
                      <Code className="w-4 h-4 mr-2" />
                      Generate Documentation
                    </Button>
                  </form>
                  
                  <div className="mt-6 p-4 bg-background rounded-lg border border-border-subtle">
                    <h4 className="font-medium mb-2">Supported Features:</h4>
                    <ul className="text-sm text-muted-foreground space-y-1">
                      <li>• Automatic README generation</li>
                      <li>• Code structure analysis</li>
                      <li>• Technology stack detection</li>
                      <li>• Installation & usage guides</li>
                      <li>• Dynamic badges generation</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Coming Soon Section */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardContent className="text-center py-12">
                <h3 className="text-xl font-semibold mb-2">Coming Soon: Full Code Documentation</h3>
                <p className="text-muted-foreground">
                  We're working on bringing you comprehensive code documentation features. Stay tuned for updates!
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* User Connection */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">
                    Github Connection
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    <span className="text-sm text-blue-500">Connected</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <img 
                      src={user?.photoURL || ''} 
                      alt={githubUsername || 'User'} 
                      className="w-16 h-16 rounded-lg bg-muted"
                    />
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-medium">@{githubUsername || '...'}</span>
                      </div>
                      <div className="text-sm text-muted-foreground">{githubEmail || user?.email}</div>
                    </div>
                  </div>

                  {isGithubUser && githubToken && githubUsername && (
                    <div className="space-y-4">
                      <GitHubGraph 
                        username={githubUsername} 
                        githubToken={githubToken}
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Premium Status Card */}
            <Card className="bg-surface-elevated border-border-subtle">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Crown className="w-5 h-5 text-yellow-500" />
                    Premium Status
                  </CardTitle>
                  {userPreferences.isPremium ? (
                    <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-700 border-yellow-500/30">
                      PREMIUM
                    </Badge>
                  ) : userPreferences.premiumRequestSent ? (
                    <Badge variant="outline" className="text-blue-500">
                      PENDING
                    </Badge>
                  ) : null}
                </div>
                <CardDescription>
                  {userPreferences.isPremium 
                    ? 'You have access to all premium features'
                    : userPreferences.premiumRequestSent
                    ? 'Please check your email to verify premium access'
                    : 'Upgrade to access premium features'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Label>Private Repositories</Label>
                      {!userPreferences.isPremium && (
                        <Badge variant="outline" className="text-yellow-500">PRO</Badge>
                      )}
                    </div>
                    <Switch
                      checked={userPreferences.enablePrivateRepos}
                      onCheckedChange={handlePrivateReposToggle}
                      disabled={!userPreferences.isPremium}
                    />
                  </div>
                  {!userPreferences.isPremium && !userPreferences.premiumRequestSent && (
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button 
                          className="w-full bg-gradient-to-r from-yellow-500 to-yellow-600 hover:from-yellow-600 hover:to-yellow-700"
                        >
                          <Crown className="w-4 h-4 mr-2" />
                          Upgrade to Premium
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Request Premium Access</DialogTitle>
                          <DialogDescription>
                            We'll send a verification email to {user?.email}. Click the link in the email to enable premium features.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 mt-4">
                          <div className="bg-muted p-4 rounded-lg space-y-2">
                            <h4 className="font-medium">Premium Features Include:</h4>
                            <ul className="text-sm text-muted-foreground space-y-1">
                              <li className="flex items-center gap-2">
                                <Crown className="w-4 h-4 text-yellow-500" />
                                Access to private repositories
                              </li>
                              <li className="flex items-center gap-2">
                                <Crown className="w-4 h-4 text-yellow-500" />
                                Advanced code analysis
                              </li>
                              <li className="flex items-center gap-2">
                                <Crown className="w-4 h-4 text-yellow-500" />
                                Priority support
                              </li>
                            </ul>
                          </div>
                          <Button 
                            className="w-full bg-gradient-to-r from-yellow-500 to-yellow-600 hover:from-yellow-600 hover:to-yellow-700"
                            onClick={requestPremiumAccess}
                            disabled={!user?.email}
                          >
                            <Crown className="w-4 h-4 mr-2" />
                            Send Verification Email
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  )}
                  {userPreferences.premiumRequestSent && (
                    <div className="text-center p-4 bg-muted rounded-lg">
                      <p className="text-sm text-muted-foreground">
                        Check your email at <span className="font-medium">{user?.email}</span> for the verification link.
                      </p>
                      <Button
                        variant="link"
                        className="mt-2 text-primary"
                        onClick={requestPremiumAccess}
                      >
                        Resend verification email
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;