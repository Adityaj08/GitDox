import { getFirestore, doc, getDoc, setDoc, collection, getDocs, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { toast } from 'sonner';

export interface ProjectData {
  name: string;
  description: string;
  language: string;
  framework: string;
  features: string[];
  installation: string;
  usage: string;
  contributing: boolean;
  license: string;
  lastUpdated: Date;
  userId: string;
  repoUrl?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  pythonRequirements?: string[];
  projectType?: 'web' | 'mobile' | 'desktop' | 'cli' | 'library' | 'api';
}

export const getProjectFromFirestore = async (userId: string, projectName: string): Promise<ProjectData | null> => {
  try {
    const projectRef = doc(db, 'users', userId, 'projects', projectName);
    const projectDoc = await getDoc(projectRef);
    
    if (projectDoc.exists()) {
      const data = projectDoc.data();
      return {
        ...data,
        lastUpdated: data.lastUpdated.toDate()
      } as ProjectData;
    }
    return null;
  } catch (error: any) {
    console.error('Error fetching project from Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to access project. Please check your account permissions.');
    }
    return null;
  }
};

export const getUserProjects = async (userId: string): Promise<ProjectData[]> => {
  try {
    const projectsRef = collection(db, 'users', userId, 'projects');
    const projectsSnapshot = await getDocs(projectsRef);
    
    return projectsSnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        lastUpdated: data.lastUpdated.toDate()
      } as ProjectData;
    });
  } catch (error: any) {
    console.error('Error fetching user projects:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to access projects. Please check your account permissions.');
    }
    return [];
  }
};

export const saveProjectToFirestore = async (userId: string, projectName: string, projectData: ProjectData): Promise<boolean> => {
  try {
    // Validate required fields before saving
    const requiredFields = ['name', 'description', 'language', 'framework', 'userId'];
    const missingFields = requiredFields.filter(field => !projectData[field as keyof ProjectData]);
    
    if (missingFields.length > 0) {
      console.error('Missing required fields:', missingFields);
      toast.error(`Missing required project data: ${missingFields.join(', ')}`);
      return false;
    }

    // Ensure userId matches
    if (projectData.userId !== userId) {
      console.error('User ID mismatch');
      toast.error('Unable to save project: user ID mismatch');
      return false;
    }

    const projectRef = doc(db, 'users', userId, 'projects', projectName);
    await setDoc(projectRef, {
      ...projectData,
      lastUpdated: new Date(),
      userId
    });

    toast.success('Project saved successfully!');
    return true;
  } catch (error: any) {
    console.error('Error saving project to Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to save project. Please check your account permissions.');
    } else {
      toast.error('Failed to save project. Please try again.');
    }
    return false;
  }
};

export const deleteProject = async (userId: string, projectName: string): Promise<boolean> => {
  try {
    const projectRef = doc(db, 'users', userId, 'projects', projectName);
    await deleteDoc(projectRef);
    toast.success('Project deleted successfully');
    return true;
  } catch (error: any) {
    console.error('Error deleting project from Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to delete project. Please check your account permissions.');
    } else {
      toast.error('Failed to delete project. Please try again.');
    }
    return false;
  }
};

export const deleteAllProjects = async (userId: string): Promise<boolean> => {
  try {
    const projectsRef = collection(db, 'users', userId, 'projects');
    const projectsSnapshot = await getDocs(projectsRef);
    
    const deletePromises = projectsSnapshot.docs.map(doc => deleteDoc(doc.ref));
    await Promise.all(deletePromises);
    
    toast.success('All projects deleted successfully');
    return true;
  } catch (error: any) {
    console.error('Error deleting all projects from Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to delete projects. Please check your account permissions.');
    } else {
      toast.error('Failed to delete projects. Please try again.');
    }
    return false;
  }
}; 

export interface ReadmeData {
  content: string;
  projectId: string;
  userId: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
}

export const saveReadmeToFirestore = async (userId: string, projectName: string, readmeContent: string): Promise<boolean> => {
  try {
    const now = Timestamp.now();
    const expiresAt = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000)); // 24 hours from now

    const readmeRef = doc(db, 'users', userId, 'readmes', projectName);
    await setDoc(readmeRef, {
      content: readmeContent,
      projectId: projectName,
      userId,
      createdAt: now,
      expiresAt
    });

    toast.success('README saved successfully!');
    return true;
  } catch (error: any) {
    console.error('Error saving README to Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to save README. Please check your account permissions.');
    } else {
      toast.error('Failed to save README. Please try again.');
    }
    return false;
  }
};

export const getReadmeFromFirestore = async (userId: string, projectName: string): Promise<ReadmeData | null> => {
  try {
    const readmeRef = doc(db, 'users', userId, 'readmes', projectName);
    const readmeDoc = await getDoc(readmeRef);
    
    if (readmeDoc.exists()) {
      const data = readmeDoc.data() as ReadmeData;
      
      // Check if README has expired
      if (data.expiresAt.toDate().getTime() < Date.now()) {
        // Delete expired README
        await deleteDoc(readmeRef);
        return null;
      }
      
      return data;
    }
    return null;
  } catch (error: any) {
    console.error('Error fetching README from Firestore:', error);
    if (error.code === 'permission-denied') {
      toast.error('Unable to access README. Please check your account permissions.');
    }
    return null;
  }
};

export const getReadmeTimeRemaining = async (userId: string, projectName: string): Promise<number | null> => {
  try {
    const readmeRef = doc(db, 'users', userId, 'readmes', projectName);
    const readmeDoc = await getDoc(readmeRef);
    
    if (readmeDoc.exists()) {
      const data = readmeDoc.data() as ReadmeData;
      const expiresAt = data.expiresAt.toDate();
      const timeRemaining = expiresAt.getTime() - Date.now();
      return Math.max(0, timeRemaining);
    }
    return null;
  } catch (error) {
    console.error('Error getting README time remaining:', error);
    return null;
  }
}; 