import axios from "axios";
import { createContext, useContext, useEffect, useState } from "react";

const AppContext = createContext();

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000"

export function AppProvider({children}) {
    
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(localStorage.getItem("token"))
    const [loading, setLoading] = useState(true)

    const api = axios.create({
        baseURL: BACKEND_URL
    })

    //update axios header when token changes
    api.interceptors.request.use((config)=>{
        const token = localStorage.getItem("token")

        if(token){
            config.headers.Authorization = `Bearer ${token}`
        }

        return config;
    })

    const loadUser = async () => {
        if(!token){
            setLoading(false)
            return;
        }
        try {
            const {data} = await api.get('/api/auth/user')
            if(data.success){
                setUser(data.user)
            }
        } catch (error) {
            localStorage.removeItem("token");
            setToken(null)
            setUser(null)
        }
        setLoading(false)
    }

    useEffect(()=>{
        loadUser()
    },[])

    const login = async (email,password) => {
        try {
            const res = await axios.post(`${BACKEND_URL}/api/auth/login`,{email,password})
            if(res.data.success){
                setToken(res.data.token)
                setUser(res.data.user)
                localStorage.setItem("token",res.data.token)
                return {success:true}
            }
            return {success:false,message:res.data.message}
        } catch (error) {
            return {success: false,message: error.respons?.data?.message || "Login Failed"}
        }
    }

    const register = async (name,email,password) => {
        try {
            const res = await axios.post(`${BACKEND_URL}/api/auth/register`,{name,email,password})
            if(res.data.success){
                setToken(res.data.token)
                setUser(res.data.user)
                localStorage.setItem("token",res.data.token)
                return {success:true}
            }
            return {success:false,message:res.data.message}
        } catch (error) {
            return {success: false,message: error.respons?.data?.message || "Registration Failed"}
        }
    }

    const logout = async () => {
        setToken(null)
        setUser(null)
        localStorage.removeItem("token")
    }

    const value = {user,token,loading,api,login,register,logout}

    return <AppContext.Provider value={value}>
        {children}
    </AppContext.Provider>
}

export function useApp() {
    
    const context = useContext(AppContext)
    if(!context) throw new Error("useApp must be used within AppProvider");

    return context;
}